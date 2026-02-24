import { readFile, readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { type Table, type TableEntry, type TableResultValue, type TableRegistry } from './types.js';
import { registerTable } from './registry.js';

// ── JSON schema types ─────────────────────────────────────────────────────────

/**
 * An entry in a table file. Supports three forms:
 *
 *   Simple string:    "Goblin patrol"
 *   Text object:      { "value": "Goblin patrol", "weight": 3, "label": "Common" }
 *   Nested reference: { "ref": "other-table-key", "weight": 2, "label": "Sub-table" }
 */
type RawEntry =
  | string
  | { value: string; weight?: number; label?: string }
  | { ref: string; weight?: number; label?: string };

/**
 * A table definition as written in JSON.
 *
 * @example
 * {
 *   "key": "encounters",
 *   "name": "Dungeon Encounters",
 *   "entries": [
 *     { "value": "Goblin patrol", "weight": 3 },
 *     "Abandoned campfire",
 *     { "ref": "boss-encounters", "weight": 1, "label": "Boss!" }
 *   ]
 * }
 */
interface RawTable {
  key: string;
  name: string;
  entries: RawEntry[];
}

/** A table file may contain a single table object or an array of tables. */
type RawTableFile = RawTable | RawTable[];

// ── Validation ────────────────────────────────────────────────────────────────

export class TableLoadError extends Error {
  constructor(filePath: string, reason: string) {
    super(`Failed to load table file "${filePath}": ${reason}`);
    this.name = 'TableLoadError';
  }
}

function assertRawTable(value: unknown, filePath: string): asserts value is RawTable {
  if (
    typeof value !== 'object' ||
    value === null ||
    typeof (value as Record<string, unknown>)['key'] !== 'string' ||
    typeof (value as Record<string, unknown>)['name'] !== 'string' ||
    !Array.isArray((value as Record<string, unknown>)['entries'])
  ) {
    throw new TableLoadError(filePath, 'each table must have "key" (string), "name" (string), and "entries" (array)');
  }
}

function parseEntry(raw: unknown, filePath: string, tableKey: string, index: number): TableEntry {
  const ctx = `table "${tableKey}", entry ${index}`;

  if (typeof raw === 'string') {
    return { weight: 1, value: { kind: 'text', value: raw } };
  }

  if (typeof raw !== 'object' || raw === null) {
    throw new TableLoadError(filePath, `${ctx}: entry must be a string or object`);
  }

  const obj = raw as Record<string, unknown>;
  const weight = obj['weight'] !== undefined ? Number(obj['weight']) : 1;
  if (!isFinite(weight) || weight <= 0) {
    throw new TableLoadError(filePath, `${ctx}: "weight" must be a positive number`);
  }

  const label = obj['label'] !== undefined ? String(obj['label']) : undefined;

  let value: TableResultValue;

  if ('ref' in obj) {
    if (typeof obj['ref'] !== 'string' || !obj['ref']) {
      throw new TableLoadError(filePath, `${ctx}: "ref" must be a non-empty string`);
    }
    value = { kind: 'nested', tableKey: obj['ref'] };
  } else if ('value' in obj) {
    if (typeof obj['value'] !== 'string') {
      throw new TableLoadError(filePath, `${ctx}: "value" must be a string`);
    }
    value = { kind: 'text', value: obj['value'] };
  } else {
    throw new TableLoadError(filePath, `${ctx}: entry must have "value" (string) or "ref" (table key)`);
  }

  return {
    weight,
    ...(label !== undefined ? { label } : {}),
    value,
  };
}

function parseRawTable(raw: RawTable, filePath: string): Omit<Table, 'totalWeight'> {
  if (!raw.key) throw new TableLoadError(filePath, '"key" must be a non-empty string');
  if (!raw.name) throw new TableLoadError(filePath, '"name" must be a non-empty string');
  if (raw.entries.length === 0) throw new TableLoadError(filePath, `table "${raw.key}" has no entries`);

  const entries = raw.entries.map((e, i) => parseEntry(e, filePath, raw.key, i));
  return { key: raw.key, name: raw.name, entries };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Parse a table JSON file and return one or more table definitions.
 * The file may contain a single table object or an array of tables.
 *
 * Does NOT register them — pass the result to `registerTable()`.
 *
 * @throws {TableLoadError} if the file is missing, invalid JSON, or fails validation.
 */
export async function loadTableFile(filePath: string): Promise<Omit<Table, 'totalWeight'>[]> {
  let raw: string;
  try {
    raw = await readFile(filePath, 'utf-8');
  } catch {
    throw new TableLoadError(filePath, 'file not found or unreadable');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new TableLoadError(filePath, 'invalid JSON');
  }

  const items: RawTable[] = Array.isArray(parsed) ? (parsed as unknown[]).map((item, i) => {
    assertRawTable(item, filePath);
    return item;
  }) : (() => { assertRawTable(parsed, filePath); return [parsed as RawTable]; })();

  return items.map((item) => parseRawTable(item, filePath));
}

/**
 * Load all `.json` files in a directory as table files and register them into a registry.
 * Files that fail to parse are skipped (errors are collected and returned).
 *
 * @returns An object containing the updated registry and any load errors.
 */
export async function loadTableDir(
  dir: string,
  registry: TableRegistry,
): Promise<{ registry: TableRegistry; errors: Array<{ file: string; error: string }> }> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return { registry, errors: [] };
  }

  let current = registry;
  const errors: Array<{ file: string; error: string }> = [];

  for (const entry of entries) {
    if (extname(entry) !== '.json') continue;
    const filePath = join(dir, entry);
    try {
      const tables = await loadTableFile(filePath);
      for (const table of tables) {
        current = registerTable(current, table);
      }
    } catch (err) {
      errors.push({
        file: entry,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { registry: current, errors };
}

/**
 * Load a single table file and register all its tables into the given registry.
 * Returns the updated registry.
 *
 * @throws {TableLoadError} on parse or validation errors.
 */
export async function addTableFile(
  registry: TableRegistry,
  filePath: string,
): Promise<TableRegistry> {
  const tables = await loadTableFile(filePath);
  let current = registry;
  for (const table of tables) {
    current = registerTable(current, table);
  }
  return current;
}
