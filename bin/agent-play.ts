#!/usr/bin/env node
/**
 * bin/agent-play.ts
 * AI-driven solo TTRPG session — Claude acts as GM, calling tools to resolve mechanics.
 *
 * Usage: npm run agent
 * Requires: ANTHROPIC_API_KEY environment variable
 */

import * as readline from 'node:readline/promises';
import { homedir } from 'node:os';
import { stdin as input, stdout as output } from 'node:process';
import { join } from 'node:path';

import Anthropic from '@anthropic-ai/sdk';

import {
  roll,
  askOracle,
  checkScene,
  generateRandomEvent,
  Likelihood,
  createCampaign,
  updateChaosFactor,
  addSession,
  addLogEntry,
  addThread,
  resolveThread,
  getActiveThreads,
  addCharacter,
  addLocation,
  listCampaigns,
  loadCampaign,
  saveCampaignToDir,
  createRegistry,
  rollOnRegistry,
  loadTableDir,
  type Campaign,
  type CampaignSummary,
  type TableRegistry,
} from '../src/index.js';

// ── ANSI helpers ──────────────────────────────────────────────────────────────

const c = {
  bold:    (s: string) => `\x1b[1m${s}\x1b[0m`,
  green:   (s: string) => `\x1b[32m${s}\x1b[0m`,
  red:     (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow:  (s: string) => `\x1b[33m${s}\x1b[0m`,
  cyan:    (s: string) => `\x1b[36m${s}\x1b[0m`,
  dim:     (s: string) => `\x1b[2m${s}\x1b[0m`,
};

function println(s = ''): void { process.stdout.write(s + '\n'); }

function chaosBar(cf: number): string {
  return `CF: ${c.bold(String(cf))}  [${c.cyan('█'.repeat(cf))}${c.dim('░'.repeat(9 - cf))}]`;
}

// ── State ─────────────────────────────────────────────────────────────────────

interface AgentState {
  campaign: Campaign;
  sessionId: string;
  savesDir: string;
  tables: TableRegistry;
}

// Module-level mutable state — set in main(), mutated by tool calls
let state: AgentState | null = null;

// ── Anthropic client ──────────────────────────────────────────────────────────

const client = new Anthropic();

// ── Tool definitions ──────────────────────────────────────────────────────────

const TOOLS: Anthropic.Messages.Tool[] = [
  {
    name: 'get_campaign_state',
    description:
      'Get the current campaign state: chaos factor, session number, active threads, ' +
      'characters, locations, recent log entries, and loaded table keys. ' +
      'Call at the start of each turn to orient yourself.',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'roll_dice',
    description:
      'Roll dice using standard notation. Returns die values, modifier, and total. ' +
      'Examples: "d20", "2d6+3", "4d6kh3" (keep highest 3).',
    input_schema: {
      type: 'object' as const,
      properties: {
        notation: { type: 'string', description: 'Dice notation string' },
        purpose:  { type: 'string', description: 'Why you are rolling (for narration context)' },
      },
      required: ['notation'],
    },
  },
  {
    name: 'ask_oracle',
    description:
      'Ask the Mythic Fate Chart a yes/no question. Returns YES/NO/EXCEPTIONAL_YES/EXCEPTIONAL_NO, ' +
      'the raw roll, and whether a random event was triggered. Use for any uncertain narrative outcome.',
    input_schema: {
      type: 'object' as const,
      properties: {
        likelihood: {
          type: 'string',
          enum: ['Impossible', 'VeryUnlikely', 'Unlikely', 'FiftyFifty', 'Likely', 'VeryLikely', 'SureThing'],
          description: 'How likely is YES, given the fiction?',
        },
        question: { type: 'string', description: 'The yes/no question being resolved' },
      },
      required: ['likelihood', 'question'],
    },
  },
  {
    name: 'check_scene',
    description:
      'Check how the current scene unfolds: PROCEEDS (as expected), ALTERED (modified by circumstances), ' +
      'or INTERRUPTED (a random event intrudes). Call at the start of each new scene.',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'generate_event',
    description:
      'Generate a random Mythic event (an action word + a subject word). ' +
      'Call whenever a random event is triggered by the oracle or a scene check.',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'roll_table',
    description: 'Roll on a loaded custom random table by its key.',
    input_schema: {
      type: 'object' as const,
      properties: {
        tableKey: { type: 'string', description: 'Table key (see availableTables in get_campaign_state)' },
      },
      required: ['tableKey'],
    },
  },
  {
    name: 'chaos_up',
    description: 'Increase the chaos factor by 1 (max 9). Call when events go against the player or chaos escalates.',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'chaos_down',
    description: 'Decrease the chaos factor by 1 (min 1). Call when the player clearly succeeds or order is restored.',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'add_log_entry',
    description: 'Record a significant event in the campaign journal.',
    input_schema: {
      type: 'object' as const,
      properties: {
        text: { type: 'string', description: 'Log entry (concise, past tense)' },
      },
      required: ['text'],
    },
  },
  {
    name: 'add_thread',
    description: 'Add a new plot thread (a goal, mystery, or ongoing situation).',
    input_schema: {
      type: 'object' as const,
      properties: {
        description: { type: 'string', description: 'Thread description' },
      },
      required: ['description'],
    },
  },
  {
    name: 'resolve_thread',
    description: 'Mark a plot thread as resolved. Pass the thread ID from get_campaign_state.',
    input_schema: {
      type: 'object' as const,
      properties: {
        threadId: { type: 'string', description: 'Thread ID to resolve' },
      },
      required: ['threadId'],
    },
  },
  {
    name: 'add_character',
    description: 'Add a new NPC or character to the campaign roster.',
    input_schema: {
      type: 'object' as const,
      properties: {
        name:        { type: 'string', description: 'Character name' },
        description: { type: 'string', description: 'Brief character description' },
      },
      required: ['name'],
    },
  },
  {
    name: 'add_location',
    description: 'Add a new location to the campaign.',
    input_schema: {
      type: 'object' as const,
      properties: {
        name:        { type: 'string', description: 'Location name' },
        description: { type: 'string', description: 'Brief location description' },
      },
      required: ['name'],
    },
  },
];

// ── Tool executor ─────────────────────────────────────────────────────────────

function executeTool(name: string, toolInput: Record<string, unknown>): string {
  // state is guaranteed non-null here: executeTool is only called from agentTurn,
  // which runs after state is initialised in main().
  const s = state!;

  try {
    switch (name) {

      case 'get_campaign_state': {
        const threads  = getActiveThreads(s.campaign);
        const session  = s.campaign.sessions.find((sess) => sess.id === s.sessionId);
        const recentLog = (session?.log ?? []).slice(-5).map((e) => e.text);
        return JSON.stringify({
          campaignName:   s.campaign.name,
          chaosFactor:    s.campaign.chaosFactor,
          sessionNumber:  s.campaign.sessions.findIndex((sess) => sess.id === s.sessionId) + 1,
          activeThreads:  threads.map((t) => ({ id: t.id, description: t.description })),
          characters:     s.campaign.characters.map((ch) => ({ id: ch.id, name: ch.name, description: ch.description })),
          locations:      s.campaign.locations.map((loc) => ({ id: loc.id, name: loc.name, description: loc.description })),
          recentLog,
          availableTables: Object.keys(s.tables.tables),
        });
      }

      case 'roll_dice': {
        const notation = String(toolInput['notation'] ?? 'd6');
        const result   = roll(notation);
        const kept    = result.dice.filter((d) => d.kept).map((d) => d.value);
        const dropped = result.dice.filter((d) => !d.kept).map((d) => d.value);
        return JSON.stringify({
          notation,
          ...(toolInput['purpose'] !== undefined ? { purpose: String(toolInput['purpose']) } : {}),
          allDice: result.dice.map((d) => d.value),
          keptDice: kept,
          ...(dropped.length > 0 ? { droppedDice: dropped } : {}),
          modifier: result.modifier,
          total: result.total,
        });
      }

      case 'ask_oracle': {
        const likStr   = String(toolInput['likelihood'] ?? 'FiftyFifty');
        const question = String(toolInput['question'] ?? '');
        const validLikelihoods = Object.values(Likelihood) as string[];
        const likelihood = validLikelihoods.includes(likStr)
          ? (likStr as Likelihood)
          : Likelihood.FiftyFifty;
        const result = askOracle(likelihood, s.campaign.chaosFactor);
        return JSON.stringify({
          question,
          answer:              result.answer,   // string enum value e.g. 'Yes', 'ExceptionalNo'
          roll:                result.roll,
          isExceptional:       result.isExceptional,
          randomEventTriggered: result.randomEvent,
          chaosFactor:         s.campaign.chaosFactor,
        });
      }

      case 'check_scene': {
        const result = checkScene(s.campaign.chaosFactor);
        return JSON.stringify({
          outcome:     result.outcome,   // 'Proceeds' | 'Altered' | 'Interrupted'
          roll:        result.roll,
          chaosFactor: s.campaign.chaosFactor,
        });
      }

      case 'generate_event': {
        const ev = generateRandomEvent();
        return JSON.stringify({ action: ev.action, subject: ev.subject });
      }

      case 'roll_table': {
        const key = String(toolInput['tableKey'] ?? '');
        const result = rollOnRegistry(s.tables, key);
        const value =
          result.resolved ??
          (result.entry.value.kind === 'text'
            ? result.entry.value.value
            : `[nested: ${result.entry.value.tableKey}]`);
        return JSON.stringify({ tableKey: key, result: value, roll: result.roll });
      }

      case 'chaos_up': {
        state = { ...s, campaign: updateChaosFactor(s.campaign, 1) };
        return JSON.stringify({ chaosFactor: state.campaign.chaosFactor });
      }

      case 'chaos_down': {
        state = { ...s, campaign: updateChaosFactor(s.campaign, -1) };
        return JSON.stringify({ chaosFactor: state.campaign.chaosFactor });
      }

      case 'add_log_entry': {
        const text = String(toolInput['text'] ?? '');
        state = { ...s, campaign: addLogEntry(s.campaign, s.sessionId, text) };
        return JSON.stringify({ logged: text });
      }

      case 'add_thread': {
        const description = String(toolInput['description'] ?? '');
        const updated = addThread(s.campaign, description);
        state = { ...s, campaign: updated };
        const newThread = getActiveThreads(updated).find((t) => t.description === description);
        return JSON.stringify({
          added: description,
          ...(newThread !== undefined ? { threadId: newThread.id } : {}),
        });
      }

      case 'resolve_thread': {
        const threadId = String(toolInput['threadId'] ?? '');
        state = { ...s, campaign: resolveThread(s.campaign, threadId) };
        return JSON.stringify({ resolved: threadId });
      }

      case 'add_character': {
        const name        = String(toolInput['name'] ?? '');
        const description = String(toolInput['description'] ?? '');
        state = { ...s, campaign: addCharacter(s.campaign, { name, description, tags: [], notes: '' }) };
        return JSON.stringify({ added: name });
      }

      case 'add_location': {
        const name        = String(toolInput['name'] ?? '');
        const description = String(toolInput['description'] ?? '');
        state = { ...s, campaign: addLocation(s.campaign, { name, description, notes: '' }) };
        return JSON.stringify({ added: name });
      }

      default:
        return JSON.stringify({ error: `Unknown tool: ${name}` });
    }
  } catch (err) {
    return JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
  }
}

// ── System prompt ─────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `\
You are the Game Master for a solo TTRPG session using the Mythic GME system.

YOUR ROLE:
- Interpret the player's actions and describe what happens in vivid, present-tense prose
- Use your tools to resolve mechanical uncertainty — never fabricate dice rolls or oracle answers
- After resolving mechanics, narrate the results in 2–4 immersive paragraphs
- Write in second person ("You push open the door...")

WORKFLOW FOR EACH PLAYER INPUT:
1. Call get_campaign_state to understand the current context
2. At the start of a new scene, call check_scene first
3. Use ask_oracle for yes/no uncertain outcomes; use roll_dice for skill checks or combat
4. If randomEventTriggered is true, call generate_event and weave those words into your narration
5. Call chaos_up when events go against the player; chaos_down when the player clearly succeeds
6. Log important story beats with add_log_entry
7. Add new threads for plot hooks; resolve threads when goals are achieved
8. Introduce NPCs with add_character, new places with add_location as they appear

ORACLE GUIDANCE:
- Choose likelihood based on how plausible the desired outcome is given the narrative fiction
- Exceptional results mean something dramatically more intense happens
- Higher chaos factor = more volatile outcomes and more random event intrusions

CHAOS FACTOR GUIDANCE (Mythic GME):
- Chaos 5 is neutral; 1 = ordered, 9 = chaotic
- Adjust after each scene or significant narrative outcome

Keep narration atmospheric and concise. Build tension, reward clever play, let the dice tell the story.`;

// ── Agent turn (streaming agentic loop) ───────────────────────────────────────

async function agentTurn(
  playerInput: string,
  history: Anthropic.Messages.MessageParam[],
): Promise<void> {
  history.push({ role: 'user', content: playerInput });

  while (true) {
    const stream = client.messages.stream({
      model:   'claude-opus-4-6',
      max_tokens: 2048,
      system:  SYSTEM_PROMPT,
      tools:   TOOLS,
      messages: history,
    });

    let inText     = false;
    let needIndent = false;

    for await (const event of stream) {
      if (event.type === 'content_block_start') {
        if (event.content_block.type === 'text') {
          println();
          inText     = true;
          needIndent = true;
        } else if (event.content_block.type === 'tool_use') {
          process.stdout.write(c.dim(`  [${event.content_block.name}]\n`));
          inText = false;
        }
      } else if (event.type === 'content_block_delta' && inText) {
        if (event.delta.type === 'text_delta') {
          if (needIndent) {
            process.stdout.write('  ');
            needIndent = false;
          }
          // Preserve indentation across newlines
          process.stdout.write(event.delta.text.replace(/\n/g, '\n  '));
        }
      } else if (event.type === 'content_block_stop' && inText) {
        process.stdout.write('\n');
        inText = false;
      }
    }

    const finalMessage = await stream.finalMessage();
    history.push({ role: 'assistant', content: finalMessage.content });

    if (finalMessage.stop_reason !== 'tool_use') break;

    // Execute tool calls and feed results back
    const toolResults: Anthropic.Messages.ToolResultBlockParam[] = finalMessage.content
      .filter((b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use')
      .map((block) => ({
        type:        'tool_result' as const,
        tool_use_id: block.id,
        content:     executeTool(block.name, block.input as Record<string, unknown>),
      }));

    history.push({ role: 'user', content: toolResults });
  }

  // Auto-save after every turn
  await saveCampaignToDir(state!.campaign, state!.savesDir);
  process.stdout.write(c.dim('\n  [saved]\n'));
}

// ── Startup (mirrors play.ts) ─────────────────────────────────────────────────

const rl = readline.createInterface({ input, output, terminal: true });

rl.on('SIGINT', () => {
  void (async () => {
    if (state !== null) {
      try { await saveCampaignToDir(state.campaign, state.savesDir); } catch { /* ignore */ }
    }
    println(c.dim('\n  Campaign saved. Goodbye.'));
    process.exit(0);
  })();
});

async function prompt(text: string): Promise<string> {
  return (await rl.question(text)).trim();
}

async function selectCampaign(savesDir: string): Promise<Campaign> {
  const campaigns = await listCampaigns(savesDir);

  if (campaigns.length === 0) {
    println(c.dim('  No campaigns found. Starting a new one.'));
    const name = await prompt('  Campaign name: ');
    return createCampaign(name.trim() || 'My Campaign');
  }

  println();
  println(c.bold('  Your campaigns:'));
  campaigns.forEach((s: CampaignSummary, i: number) => {
    const date = new Date(s.updatedAt).toLocaleDateString();
    println(`  ${c.cyan(String(i + 1))}. ${c.bold(s.name)}  ${c.dim(`CF:${s.chaosFactor}  ${s.sessionCount} sessions  ${date}`)}`);
  });
  println(`  ${c.cyan('N')}. New campaign`);
  println();

  while (true) {
    const raw = await prompt('  Choose: ');
    if (raw.toLowerCase() === 'n') {
      const name = await prompt('  Campaign name: ');
      return createCampaign(name.trim() || 'My Campaign');
    }
    const n       = parseInt(raw, 10);
    const summary = campaigns[n - 1];
    if (!isNaN(n) && summary !== undefined) {
      return await loadCampaign(summary.filePath);
    }
    println(c.red('  Invalid choice.'));
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  if (!process.env['ANTHROPIC_API_KEY']) {
    println(c.red('\n  Error: ANTHROPIC_API_KEY is not set.'));
    println(c.dim('  Export it before running: export ANTHROPIC_API_KEY=sk-ant-...'));
    process.exit(1);
  }

  const savesDir  = process.env['SOLO_PLAY_DIR'] ?? `${homedir()}/solo-play-saves`;
  const tablesDir = join(savesDir, 'tables');

  println();
  println(c.bold(c.cyan('  ╔═══════════════════════════════╗')));
  println(c.bold(c.cyan('  ║   SOLO PLAY  ·  AI GM MODE   ║')));
  println(c.bold(c.cyan('  ╚═══════════════════════════════╝')));
  println(c.dim('  model: claude-opus-4-6'));
  println(c.dim(`  saves: ${savesDir}`));
  println();

  let campaign = await selectCampaign(savesDir);

  // Session setup
  let sessionId: string;
  if (campaign.sessions.length > 0) {
    const raw = await prompt('  Start a new session? [Y/n]: ');
    if (raw.toLowerCase() !== 'n') campaign = addSession(campaign);
    sessionId = campaign.sessions[campaign.sessions.length - 1]!.id;
  } else {
    campaign  = addSession(campaign);
    sessionId = campaign.sessions[0]!.id;
  }

  await saveCampaignToDir(campaign, savesDir);

  // Load custom tables
  const { registry: tables, errors: tableErrors } = await loadTableDir(tablesDir, createRegistry());
  const tableCount = Object.keys(tables.tables).length;
  if (tableCount > 0) println(c.dim(`  Loaded ${tableCount} table(s)`));
  for (const { file, error } of tableErrors) {
    println(c.yellow(`  ⚠ Table "${file}": ${error}`));
  }

  // Initialise shared state
  state = { campaign, sessionId, savesDir, tables };

  const sessionNum = campaign.sessions.findIndex((s) => s.id === sessionId) + 1;
  println();
  println(`  ${c.bold('▶')} ${c.bold(campaign.name)}  ${chaosBar(campaign.chaosFactor)}  ${c.dim(`Session #${sessionNum}`)}`);
  println(c.dim('  Describe what you do. Claude will act as your GM.'));
  println(c.dim('  Commands: "status" to see campaign state, "quit" to save and exit.'));
  println();

  const history: Anthropic.Messages.MessageParam[] = [];

  // REPL loop
  while (true) {
    const line = await prompt(c.dim('> '));
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed === 'quit' || trimmed === 'q' || trimmed === 'exit') {
      await saveCampaignToDir(state.campaign, savesDir);
      println(c.dim('\n  Campaign saved. Good luck out there.\n'));
      rl.close();
      process.exit(0);
    }

    if (trimmed === 'status' || trimmed === 'st') {
      println();
      println(`  ${c.bold(state.campaign.name)}  ${chaosBar(state.campaign.chaosFactor)}`);
      println(
        `  Threads: ${getActiveThreads(state.campaign).length}  |` +
        `  Characters: ${state.campaign.characters.length}  |` +
        `  Locations: ${state.campaign.locations.length}`,
      );
      println();
      continue;
    }

    try {
      await agentTurn(trimmed, history);
    } catch (err) {
      println(c.red(`\n  Error: ${err instanceof Error ? err.message : String(err)}\n`));
    }
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`\nFatal error: ${String(err)}\n`);
  process.exit(1);
});
