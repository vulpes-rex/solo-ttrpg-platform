// ── RNG ───────────────────────────────────────────────────────────────────────
export type { Rng } from './rng/rng.js';
export { createSeededRng, defaultRng } from './rng/rng.js';

// ── Dice Engine ───────────────────────────────────────────────────────────────
export type {
  DiceExpression,
  DieResult,
  RollResult,
  KeepDropMode,
  KeepDropModifier,
} from './dice/types.js';
export { DiceParseError } from './dice/types.js';
export { parseDiceNotation } from './dice/parser.js';
export { evaluate } from './dice/evaluator.js';
export { roll, rollD100, rollD10 } from './dice/notation.js';

// ── Oracle ────────────────────────────────────────────────────────────────────
export { Likelihood, YesNo, SceneOutcome } from './oracle/types.js';
export type {
  OracleResult,
  SceneResult,
  RandomEvent,
} from './oracle/types.js';
export { askOracle } from './oracle/fate.js';
export { checkScene } from './oracle/scene.js';
export { generateRandomEvent, ACTION_TABLE, SUBJECT_TABLE } from './oracle/events.js';

// ── Tables Engine ─────────────────────────────────────────────────────────────
export type {
  TableEntry,
  Table,
  TableResult,
  TableResultValue,
  TableRegistry,
} from './tables/types.js';
export { createRegistry, registerTable, lookupTable } from './tables/registry.js';
export { rollOnTable, rollOnRegistry, buildTable } from './tables/roller.js';
export { TableLoadError, loadTableFile, loadTableDir, addTableFile } from './tables/loader.js';

// ── Campaign Journal ──────────────────────────────────────────────────────────
export type {
  Campaign,
  Session,
  Character,
  Location,
  Thread,
  LogEntry,
  ThreadStatus,
} from './journal/types.js';
export {
  createCampaign,
  updateChaosFactor,
  addSession,
  addLogEntry,
  getSession,
  addCharacter,
  updateCharacter,
  removeCharacter,
  findCharacter,
  addLocation,
  updateLocation,
  addThread,
  updateThread,
  resolveThread,
  getActiveThreads,
} from './journal/operations.js';

// ── Persistence ───────────────────────────────────────────────────────────────
export type { CampaignSummary } from './persist/storage.js';
export {
  saveCampaign,
  loadCampaign,
  deleteCampaign,
  listCampaigns,
  campaignFilePath,
  saveCampaignToDir,
} from './persist/storage.js';
