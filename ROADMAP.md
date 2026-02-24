# solo-play Roadmap

Status markers: `[ ]` pending · `[~]` in-progress · `[x]` done

---

## Foundation (complete)

- [x] Seeded RNG (Mulberry32)
- [x] Dice engine — full notation parser, evaluator, keep/drop modifiers
- [x] Mythic GME oracle — Fate Chart, scene checks, random event tables
- [x] Random table engine — weighted entries, nested table references, registry
- [x] Table file loader — JSON files, array or single table, error collection
- [x] Campaign journal — pure functions, sessions, threads, characters, locations
- [x] Persistence — save/load/list campaigns, file-per-campaign storage
- [x] CLI REPL (`npm run play`) — full command set, auto-save, ANSI output
- [x] AI GM mode (`npm run agent`) — Claude as streaming GM, 13 tools, auto-save
- [x] Test suite — 113 tests, Vitest, seeded RNG for determinism
- [x] Coverage reporting — v8, lcov output
- [x] Coverage thresholds — fail CI if coverage regresses
- [x] CI pipeline — GitHub Actions, runs lint + test on every push

---

## AI GM Quality

- [ ] **Genre / tone setting** *(High)*
  Set campaign genre ("dark fantasy", "space opera", "horror") at creation. Stored in
  `Campaign` and injected into the GM system prompt so every response matches the tone.

- [ ] **World description file** *(High)*
  Read `~/solo-play-saves/world.md` (or per-campaign `<id>.world.md`) and prepend it
  to every AI context. Lets players write lore/setting notes that the GM never forgets.

- [ ] **Session opener recap** *(Medium)*
  On session start, send the last session's log to the GM and ask it to narrate a
  "Previously…" recap before the first player input.

- [ ] **Inline tool result display** *(Medium)*
  Show `[ask_oracle → YES (roll 34, CF 5)]` instead of just `[ask_oracle]`, so
  players see the mechanical outcome as it streams.

- [ ] **History summarisation** *(High)*
  After every N turns, compress old conversation history with a summarisation call
  to stay well under the context window for long campaigns. Summarised text is stored
  in the campaign journal so it's never lost.

---

## Player Character

- [ ] **PC stats** *(High)*
  Add `PlayerCharacter` type to the journal (`name`, `hp`, `maxHp`, `stats`, `notes`).
  Operations: `setPlayerCharacter`, `updateHp`, `updateStat`. Exposed as a GM tool so
  Claude references HP and stats when resolving outcomes.

- [ ] **Inventory** *(Medium)*
  Simple string-array list on `PlayerCharacter`. GM tool `add_item` / `remove_item`.
  GM considers inventory when describing what the player can do.

---

## Tables & Content

- [ ] **YAML table file support** *(Medium)*
  Extend `loadTableFile` / `loadTableDir` to accept `.yaml` / `.yml` files using a
  zero-dep YAML subset parser (or `js-yaml` as an optional dep).

- [ ] **Bundled table packs** *(Low)*
  Ship a `tables/` directory with common TTRPG tables (weather, NPC traits, loot,
  city events, dungeon rooms) as ready-to-copy JSON files.

- [ ] **Multi-roll entries** *(Low)*
  Add `"rolls": 2` to a table entry definition so picking that entry triggers N sub-rolls
  on the same (or another) table. Useful for loot and encounter generation.

---

## Session Utilities

- [ ] **Export session log to Markdown** *(Medium)*
  `npm run export` (or a CLI command) writes the current session's log entries to
  `<savesDir>/<campaignName>-session-N.md` with timestamps and chaos factor history.

- [ ] **Campaign backup / restore** *(Low)*
  ZIP a full campaign directory (saves + tables) to a single file. Useful for sharing
  or version-snapshotting a campaign.

---

## Testing

- [ ] **Test coverage for `executeTool` in agent-play.ts** *(High)*
  Extract tool executor into `src/agent/tools.ts` as a pure function
  `executeTool(state, name, input) → [result, newState]`. Write unit tests covering
  every tool, including error paths.

- [ ] **Integration test for `agentTurn`** *(Medium)*
  Mock the Anthropic client to return scripted tool-use sequences. Verify that campaign
  state mutations are correct end-to-end.

- [ ] **Property-based tests for dice parser** *(Low)*
  Use `fast-check` to fuzz the dice notation parser — any valid expression should
  parse without throwing; invalid strings should always throw `DiceParseError`.

---

## Larger Features

- [ ] **Web UI** *(Large)*
  Browser-based interface: textarea for player input, styled streaming GM output,
  campaign state sidebar. Built with a minimal server (e.g. `Hono`) + plain HTML/CSS.
  No framework required.

- [ ] **Rules system integration** *(Medium)*
  Let players define a resolution system in `rules.json` (e.g. `"2d6 + stat, 7+ = success"`).
  The GM reads it as a tool and applies the right dice formula automatically.

- [ ] **In-game calendar / time tracking** *(Low)*
  `advanceTime(campaign, days)` and a `currentDate` field on `Campaign`. GM uses it
  to track in-world time passing and season changes.
