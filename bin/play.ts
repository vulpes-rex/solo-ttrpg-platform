#!/usr/bin/env node
import * as readline from 'node:readline/promises';
import { homedir } from 'node:os';
import { stdin as input, stdout as output } from 'node:process';
import {
  roll,
  askOracle,
  checkScene,
  generateRandomEvent,
  Likelihood,
  YesNo,
  SceneOutcome,
  DiceParseError,
  createCampaign,
  updateChaosFactor,
  addSession,
  addLogEntry,
  addThread,
  resolveThread,
  updateThread,
  getActiveThreads,
  addCharacter,
  addLocation,
  listCampaigns,
  saveCampaignToDir,
  createRegistry,
  rollOnRegistry,
  loadTableDir,
  addTableFile,
  type Campaign,
  type CampaignSummary,
  type TableRegistry,
} from '../src/index.js';
import { join } from 'node:path';

// ── ANSI helpers ──────────────────────────────────────────────────────────────

const c = {
  bold:   (s: string) => `\x1b[1m${s}\x1b[0m`,
  green:  (s: string) => `\x1b[32m${s}\x1b[0m`,
  red:    (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  cyan:   (s: string) => `\x1b[36m${s}\x1b[0m`,
  dim:    (s: string) => `\x1b[2m${s}\x1b[0m`,
  magenta:(s: string) => `\x1b[35m${s}\x1b[0m`,
};

function chaosBar(cf: number): string {
  const filled = '█'.repeat(cf);
  const empty  = '░'.repeat(9 - cf);
  return `CF: ${c.bold(String(cf))}  [${c.cyan(filled)}${c.dim(empty)}]`;
}

function println(s = ''): void { process.stdout.write(s + '\n'); }

// ── State ─────────────────────────────────────────────────────────────────────

interface ReplState {
  campaign: Campaign;
  sessionId: string;
  savesDir: string;
  tables: TableRegistry;
  tablesDir: string;
}

async function autoSave(state: ReplState): Promise<void> {
  await saveCampaignToDir(state.campaign, state.savesDir);
}

// ── Readline setup ────────────────────────────────────────────────────────────

const rl = readline.createInterface({ input, output, terminal: true });

async function ask(prompt: string): Promise<string> {
  return (await rl.question(prompt)).trim();
}

// ── Likelihood picker ─────────────────────────────────────────────────────────

const LIKELIHOODS: Array<{ label: string; short: string; value: Likelihood }> = [
  { label: 'Impossible',   short: 'i',   value: Likelihood.Impossible },
  { label: 'Very Unlikely',short: 'vu',  value: Likelihood.VeryUnlikely },
  { label: 'Unlikely',     short: 'u',   value: Likelihood.Unlikely },
  { label: '50/50',        short: '50',  value: Likelihood.FiftyFifty },
  { label: 'Likely',       short: 'l',   value: Likelihood.Likely },
  { label: 'Very Likely',  short: 'vl',  value: Likelihood.VeryLikely },
  { label: 'Sure Thing',   short: 's',   value: Likelihood.SureThing },
];

async function pickLikelihood(): Promise<Likelihood> {
  println();
  println('  ' + c.dim('Likelihood:'));
  println('  1) Impossible    2) Very Unlikely    3) Unlikely');
  println('  4) 50/50         5) Likely           6) Very Likely    7) Sure Thing');
  println('  ' + c.dim('(or: i, vu, u, 50, l, vl, s)'));
  while (true) {
    const raw = await ask('  > ');
    const n = parseInt(raw, 10);
    if (n >= 1 && n <= 7) return LIKELIHOODS[n - 1]!.value;
    const match = LIKELIHOODS.find((x) => x.short === raw.toLowerCase());
    if (match !== undefined) return match.value;
    println('  ' + c.red('Enter 1–7 or shorthand (i, vu, u, 50, l, vl, s).'));
  }
}

// ── Output formatters ─────────────────────────────────────────────────────────

function formatRoll(result: ReturnType<typeof roll>): string {
  const vals = result.dice.map((d) => (d.kept ? String(d.value) : c.dim(`(${d.value})`)));
  const valStr = `[${vals.join(', ')}]`;
  const modStr = result.modifier > 0
    ? ` +${result.modifier}`
    : result.modifier < 0
    ? ` ${result.modifier}`
    : '';
  return `${c.cyan(result.expression)}  ${valStr}${modStr} = ${c.bold(String(result.total))}`;
}

function formatOracle(
  result: ReturnType<typeof askOracle>,
  likelihood: Likelihood,
  cf: number,
): string {
  const { answer, roll: r, isExceptional, randomEvent } = result;

  const likeStr = LIKELIHOODS.find((x) => x.value === likelihood)?.label ?? '';
  const cfStr   = `CF ${cf}`;

  let answerStr: string;
  if (answer === YesNo.Yes)            answerStr = c.green(c.bold('YES'));
  else if (answer === YesNo.ExceptionalYes) answerStr = c.green(c.bold('★ EXCEPTIONAL YES'));
  else if (answer === YesNo.No)        answerStr = c.red(c.bold('NO'));
  else                                 answerStr = c.red(c.bold('★ EXCEPTIONAL NO'));

  let out = `  → ${answerStr}  ${c.dim(`(roll ${r}, ${likeStr}, ${cfStr})`)}`;

  if (randomEvent) {
    const ev = generateRandomEvent();
    out += `\n  ${c.yellow('⚡ RANDOM EVENT:')} ${c.bold(ev.action)} ${c.bold(ev.subject)}`;
  } else if (isExceptional) {
    out += `\n  ${c.magenta('★ Something exceptional happens…')}`;
  }
  return out;
}

function formatScene(result: ReturnType<typeof checkScene>, cf: number): string {
  const { outcome, roll: r } = result;
  let label: string;
  if (outcome === SceneOutcome.Proceeds)    label = c.green('Proceeds as expected');
  else if (outcome === SceneOutcome.Altered)label = c.yellow('Scene is Altered');
  else                                      label = c.red('Scene Interrupted — Random Event!');

  let out = `  → ${c.bold(label)}  ${c.dim(`(roll ${r} vs CF ${cf})`)}`;

  if (outcome === SceneOutcome.Interrupted) {
    const ev = generateRandomEvent();
    out += `\n  ${c.yellow('⚡')} ${c.bold(ev.action)} ${c.bold(ev.subject)}`;
  }
  return out;
}

// ── Commands ──────────────────────────────────────────────────────────────────

async function cmdRoll(args: string): Promise<void> {
  const expr = args.trim();
  if (!expr) { println(c.red('  Usage: roll <notation>  e.g. roll 2d6+3')); return; }
  try {
    println(formatRoll(roll(expr)));
  } catch (err) {
    if (err instanceof DiceParseError) {
      println(c.red(`  Invalid notation: "${expr}"`));
    } else {
      throw err;
    }
  }
}

async function cmdAsk(state: ReplState): Promise<ReplState> {
  const likelihood = await pickLikelihood();
  const question   = await ask('  Question (optional): ');
  if (question) println(c.dim(`  "${question}"`));
  const result     = askOracle(likelihood, state.campaign.chaosFactor);
  println(formatOracle(result, likelihood, state.campaign.chaosFactor));

  // Auto-log oracle result to session
  const likeStr = LIKELIHOODS.find((x) => x.value === likelihood)?.label ?? '';
  const answer  = result.answer;
  const logText = question
    ? `[Oracle] ${question} → ${answer} (${likeStr}, CF ${state.campaign.chaosFactor})`
    : `[Oracle] ${answer} (${likeStr}, CF ${state.campaign.chaosFactor})`;
  const campaign = addLogEntry(state.campaign, state.sessionId, logText);
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  return next;
}

async function cmdScene(state: ReplState): Promise<void> {
  const result = checkScene(state.campaign.chaosFactor);
  println(formatScene(result, state.campaign.chaosFactor));
}

async function cmdEvent(): Promise<void> {
  const ev = generateRandomEvent();
  println(`  ${c.yellow('⚡ RANDOM EVENT')}`);
  println(`  ${c.bold(ev.action)} — ${c.bold(ev.subject)}`);
  println(c.dim(`  (action roll: ${ev.actionRoll}, subject roll: ${ev.subjectRoll})`));
}

async function cmdChaos(dir: '+' | '-', state: ReplState): Promise<ReplState> {
  const campaign = updateChaosFactor(state.campaign, dir === '+' ? 1 : -1);
  println(`  ${chaosBar(campaign.chaosFactor)}`);
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  return next;
}

async function cmdLog(text: string, state: ReplState): Promise<ReplState> {
  if (!text) { println(c.red('  Usage: log <text>')); return state; }
  const campaign = addLogEntry(state.campaign, state.sessionId, text);
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  println(c.dim('  [logged]'));
  return next;
}

function cmdSession(state: ReplState): void {
  const session = state.campaign.sessions.find((s) => s.id === state.sessionId);
  if (!session) { println(c.red('  No active session.')); return; }
  const entries = session.log.slice(-10);
  if (entries.length === 0) { println(c.dim('  (no log entries yet)')); return; }
  println();
  for (const entry of entries) {
    const ts = new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    println(`  ${c.dim(ts)}  ${entry.text}`);
  }
  println();
}

function cmdThreads(state: ReplState): void {
  const threads = getActiveThreads(state.campaign);
  if (threads.length === 0) { println(c.dim('  (no active threads)')); return; }
  println();
  threads.forEach((t, i) => println(`  ${c.cyan(String(i + 1))}. ${t.description}`));
  println();
}

async function cmdThreadAdd(text: string, state: ReplState): Promise<ReplState> {
  if (!text) { println(c.red('  Usage: thread add <description>')); return state; }
  const campaign = addThread(state.campaign, text);
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  println(c.dim(`  [thread added: "${text}"]`));
  return next;
}

async function cmdThreadResolve(nStr: string, state: ReplState): Promise<ReplState> {
  const n = parseInt(nStr, 10);
  const threads = getActiveThreads(state.campaign);
  const thread = threads[n - 1];
  if (isNaN(n) || thread === undefined) {
    println(c.red(`  No active thread #${nStr}. Use "threads" to list.`));
    return state;
  }
  const campaign = resolveThread(state.campaign, thread.id);
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  println(c.dim(`  [resolved: "${thread.description}"]`));
  return next;
}

async function cmdThreadSuspend(nStr: string, state: ReplState): Promise<ReplState> {
  const n = parseInt(nStr, 10);
  const threads = getActiveThreads(state.campaign);
  const thread = threads[n - 1];
  if (isNaN(n) || thread === undefined) {
    println(c.red(`  No active thread #${nStr}. Use "threads" to list.`));
    return state;
  }
  const campaign = updateThread(state.campaign, thread.id, { status: 'suspended' });
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  println(c.dim(`  [suspended: "${thread.description}"]`));
  return next;
}

function cmdChars(state: ReplState): void {
  const { characters } = state.campaign;
  if (characters.length === 0) { println(c.dim('  (no characters yet)')); return; }
  println();
  characters.forEach((ch, i) => {
    println(`  ${c.cyan(String(i + 1))}. ${c.bold(ch.name)}${ch.description ? '  ' + c.dim(ch.description) : ''}`);
  });
  println();
}

async function cmdCharAdd(state: ReplState): Promise<ReplState> {
  const name = await ask('  Name: ');
  if (!name) { println(c.red('  Name is required.')); return state; }
  const description = await ask('  Description (optional): ');
  const campaign = addCharacter(state.campaign, { name, description, tags: [], notes: '' });
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  println(c.dim(`  [character added: "${name}"]`));
  return next;
}

function cmdLocs(state: ReplState): void {
  const { locations } = state.campaign;
  if (locations.length === 0) { println(c.dim('  (no locations yet)')); return; }
  println();
  locations.forEach((loc, i) => {
    println(`  ${c.cyan(String(i + 1))}. ${c.bold(loc.name)}${loc.description ? '  ' + c.dim(loc.description) : ''}`);
  });
  println();
}

async function cmdLocAdd(state: ReplState): Promise<ReplState> {
  const name = await ask('  Name: ');
  if (!name) { println(c.red('  Name is required.')); return state; }
  const description = await ask('  Description (optional): ');
  const campaign = addLocation(state.campaign, { name, description, notes: '' });
  const next: ReplState = { ...state, campaign };
  await autoSave(next);
  println(c.dim(`  [location added: "${name}"]`));
  return next;
}

function cmdTableList(state: ReplState): void {
  const keys = Object.keys(state.tables.tables);
  if (keys.length === 0) {
    println(c.dim(`  (no tables loaded — drop .json files in ${state.tablesDir})`));
    return;
  }
  println();
  for (const key of keys.sort()) {
    const t = state.tables.tables[key]!;
    println(`  ${c.cyan(key)}  ${c.dim(`"${t.name}"  ${t.entries.length} entries`)}`);
  }
  println();
}

async function cmdTableRoll(key: string, state: ReplState): Promise<void> {
  if (!key) { println(c.red('  Usage: table roll <key>')); return; }
  try {
    const result = rollOnRegistry(state.tables, key);
    println(`  ${c.cyan(key)}  →  ${c.bold(result.resolved ?? result.entry.value.kind === 'text' ? '' : key)}`);
    if (result.resolved !== undefined) {
      println(`  ${c.bold(result.resolved)}`);
    }
  } catch {
    println(c.red(`  No table with key "${key}". Use "table list" to see loaded tables.`));
  }
}

async function cmdTableLoad(filePath: string, state: ReplState): Promise<ReplState> {
  if (!filePath) { println(c.red('  Usage: table load <path>')); return state; }
  try {
    const tables = await addTableFile(state.tables, filePath);
    const before = Object.keys(state.tables.tables).length;
    const after  = Object.keys(tables.tables).length;
    println(c.dim(`  [loaded ${after - before} table(s) from "${filePath}"]`));
    return { ...state, tables };
  } catch (err) {
    println(c.red(`  ${err instanceof Error ? err.message : String(err)}`));
    return state;
  }
}

function cmdStatus(state: ReplState): void {
  const { campaign } = state;
  const session = campaign.sessions.find((s) => s.id === state.sessionId);
  println();
  println(`  ${c.bold(campaign.name)}`);
  println(`  ${chaosBar(campaign.chaosFactor)}`);
  println(`  Sessions: ${campaign.sessions.length}  |  Log entries this session: ${session?.log.length ?? 0}`);
  println(`  Active threads: ${getActiveThreads(campaign).length}  |  Characters: ${campaign.characters.length}  |  Locations: ${campaign.locations.length}`);
  println();
}

async function cmdSave(state: ReplState): Promise<void> {
  await autoSave(state);
  println(c.dim('  [saved]'));
}

function cmdHelp(): void {
  println();
  println(c.bold('  ── Dice ──────────────────────────────'));
  println('  roll <expr>       r <expr>    Roll dice: 2d6+3, 4d6kh3, d20…');
  println();
  println(c.bold('  ── Oracle ────────────────────────────'));
  println('  ask               ?           Ask a yes/no question');
  println('  scene             sc          Check if scene proceeds or is altered');
  println('  event             ev          Generate a random event (action + subject)');
  println();
  println(c.bold('  ── Chaos ─────────────────────────────'));
  println('  chaos +           cf +        Increase Chaos Factor by 1');
  println('  chaos -           cf -        Decrease Chaos Factor by 1');
  println();
  println(c.bold('  ── Journal ───────────────────────────'));
  println('  log <text>        note        Write a log entry to the current session');
  println('  session           hist        Show last 10 log entries');
  println();
  println(c.bold('  ── Threads ───────────────────────────'));
  println('  threads           t           List active plot threads');
  println('  thread add <text> t add       Add a new thread');
  println('  thread resolve <n> t res <n>  Resolve thread by number');
  println('  thread suspend <n> t sus <n>  Suspend thread by number');
  println();
  println(c.bold('  ── Characters & Locations ────────────'));
  println('  chars             c           List characters');
  println('  char add          c add       Add a character (prompts)');
  println('  locs              l           List locations');
  println('  loc add           l add       Add a location (prompts)');
  println();
  println(c.bold('  ── Tables ────────────────────────────'));
  println('  table list        tbl         Show loaded table keys');
  println('  table roll <key>  tbl <key>   Roll on a named table');
  println('  table load <file>             Load a .json table file at runtime');
  println(c.dim('  (tables auto-load from <savesDir>/tables/ at startup)'));
  println();
  println(c.bold('  ── Campaign ──────────────────────────'));
  println('  status            st          Campaign summary');
  println('  save                          Save campaign to disk');
  println('  quit              q, exit     Save and exit');
  println();
}

// ── Command dispatcher ────────────────────────────────────────────────────────

async function handleCommand(raw: string, state: ReplState): Promise<ReplState> {
  const [cmd = '', ...rest] = raw.split(' ');
  const args = rest.join(' ').trim();
  const sub  = rest[0]?.trim() ?? '';

  switch (cmd.toLowerCase()) {
    // Dice
    case 'roll': case 'r':
      await cmdRoll(args); return state;

    // Oracle
    case 'ask': case '?': case 'oracle':
      return await cmdAsk(state);
    case 'scene': case 'sc':
      await cmdScene(state); return state;
    case 'event': case 'ev':
      await cmdEvent(); return state;

    // Chaos
    case 'chaos': case 'cf':
      if (sub === '+') return await cmdChaos('+', state);
      if (sub === '-') return await cmdChaos('-', state);
      println(c.red('  Usage: chaos +  or  chaos -'));
      return state;

    // Journal
    case 'log': case 'note': case '>':
      return await cmdLog(args, state);
    case 'session': case 'hist':
      cmdSession(state); return state;

    // Threads
    case 'threads': case 't':
      if (sub === '' || sub === undefined) { cmdThreads(state); return state; }
      if (sub === 'add') return await cmdThreadAdd(rest.slice(1).join(' ').trim(), state);
      if (sub === 'res' || sub === 'resolve') return await cmdThreadResolve(rest[1] ?? '', state);
      if (sub === 'sus' || sub === 'suspend') return await cmdThreadSuspend(rest[1] ?? '', state);
      println(c.red('  Unknown thread subcommand. Try: thread add, thread resolve <n>, thread suspend <n>'));
      return state;
    case 'thread':
      if (sub === 'add') return await cmdThreadAdd(rest.slice(1).join(' ').trim(), state);
      if (sub === 'res' || sub === 'resolve') return await cmdThreadResolve(rest[1] ?? '', state);
      if (sub === 'sus' || sub === 'suspend') return await cmdThreadSuspend(rest[1] ?? '', state);
      println(c.red('  Unknown thread subcommand.'));
      return state;

    // Characters
    case 'chars': case 'c':
      if (sub === '' || sub === undefined) { cmdChars(state); return state; }
      if (sub === 'add') return await cmdCharAdd(state);
      println(c.red('  Unknown chars subcommand. Try: chars add'));
      return state;
    case 'char':
      if (sub === 'add') return await cmdCharAdd(state);
      println(c.red('  Unknown char subcommand. Try: char add'));
      return state;

    // Locations
    case 'locs': case 'l':
      if (sub === '' || sub === undefined) { cmdLocs(state); return state; }
      if (sub === 'add') return await cmdLocAdd(state);
      println(c.red('  Unknown locs subcommand.'));
      return state;
    case 'loc':
      if (sub === 'add') return await cmdLocAdd(state);
      println(c.red('  Unknown loc subcommand. Try: loc add'));
      return state;

    // Tables
    case 'table': case 'tbl':
      if (sub === 'list' || sub === '') { cmdTableList(state); return state; }
      if (sub === 'roll') return (await cmdTableRoll(rest.slice(1).join(' ').trim(), state), state);
      if (sub === 'load') return await cmdTableLoad(rest.slice(1).join(' ').trim(), state);
      // shorthand: "tbl <key>" rolls directly
      if (cmd.toLowerCase() === 'tbl' && sub !== '') {
        await cmdTableRoll(args, state); return state;
      }
      println(c.red('  Unknown table subcommand. Try: table list, table roll <key>, table load <file>'));
      return state;

    // Status / Save / Quit
    case 'status': case 'st':
      cmdStatus(state); return state;
    case 'save':
      await cmdSave(state); return state;
    case 'help': case 'h':
      cmdHelp(); return state;
    case 'quit': case 'q': case 'exit':
      await autoSave(state);
      println(c.dim('\n  Campaign saved. Good luck out there.\n'));
      rl.close();
      process.exit(0);

    case '':
      return state;

    default:
      println(c.red(`  Unknown command "${cmd}". Type "help" for a list.`));
      return state;
  }
}

// ── Startup ───────────────────────────────────────────────────────────────────

async function selectCampaign(savesDir: string): Promise<Campaign> {
  const campaigns = await listCampaigns(savesDir);

  if (campaigns.length === 0) {
    println(c.dim('  No campaigns found. Starting a new one.'));
    const name = await ask('  Campaign name: ');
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
    const raw = await ask('  Choose: ');
    if (raw.toLowerCase() === 'n') {
      const name = await ask('  Campaign name: ');
      return createCampaign(name.trim() || 'My Campaign');
    }
    const n = parseInt(raw, 10);
    const summary = campaigns[n - 1];
    if (!isNaN(n) && summary !== undefined) {
      const { loadCampaign } = await import('../src/persist/storage.js');
      return await loadCampaign(summary.filePath);
    }
    println(c.red('  Invalid choice.'));
  }
}

async function main(): Promise<void> {
  const savesDir = process.env['SOLO_PLAY_DIR'] ?? `${homedir()}/solo-play-saves`;

  println();
  const tablesDir = join(savesDir, 'tables');

  println();
  println(c.bold(c.cyan('  ╔══════════════════════════╗')));
  println(c.bold(c.cyan('  ║     SOLO  PLAY  TTRPG    ║')));
  println(c.bold(c.cyan('  ╚══════════════════════════╝')));
  println(c.dim(`  saves: ${savesDir}`));
  println(c.dim(`  tables: ${tablesDir}`));
  println();

  let campaign = await selectCampaign(savesDir);

  // Session setup
  let sessionId: string;
  if (campaign.sessions.length > 0) {
    const raw = await ask('  Start a new session? [Y/n]: ');
    if (raw.toLowerCase() !== 'n') {
      campaign = addSession(campaign);
    }
    sessionId = campaign.sessions[campaign.sessions.length - 1]!.id;
  } else {
    campaign = addSession(campaign);
    sessionId = campaign.sessions[0]!.id;
  }

  // Initial save
  await saveCampaignToDir(campaign, savesDir);

  // Load tables from tablesDir
  const { registry: tables, errors: tableErrors } = await loadTableDir(tablesDir, createRegistry());
  const tableCount = Object.keys(tables.tables).length;
  if (tableCount > 0) {
    println(c.dim(`  Loaded ${tableCount} table(s) from tables/`));
  }
  for (const { file, error } of tableErrors) {
    println(c.yellow(`  ⚠ Table "${file}": ${error}`));
  }

  const sessionNum = campaign.sessions.findIndex((s) => s.id === sessionId) + 1;
  println();
  println(`  ${c.bold('▶')} ${c.bold(campaign.name)}  ${chaosBar(campaign.chaosFactor)}  ${c.dim(`Session #${sessionNum}`)}`);
  println(c.dim('  Type "help" for commands, "quit" to save and exit.'));
  println();

  let state: ReplState = { campaign, sessionId, savesDir, tables, tablesDir };

  // REPL loop
  while (true) {
    const line = await ask(c.dim('> '));
    state = await handleCommand(line.trim(), state);
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`\nFatal error: ${String(err)}\n`);
  process.exit(1);
});
