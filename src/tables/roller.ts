import { type Rng, defaultRng } from '../rng/rng.js';
import {
  type Table,
  type TableEntry,
  type TableRegistry,
  type TableResult,
  type TableResultValue,
} from './types.js';
import { lookupTable } from './registry.js';

/**
 * Roll on a table using weighted random selection.
 * Resolves one level of nested table references if a registry is provided.
 */
export function rollOnTable(
  table: Table,
  rng: Rng = defaultRng,
  registry?: TableRegistry,
): TableResult {
  const roll = rng.nextInt(1, table.totalWeight);
  let cumulative = 0;
  let selected: TableEntry | undefined;

  for (const entry of table.entries) {
    cumulative += entry.weight;
    if (roll <= cumulative) {
      selected = entry;
      break;
    }
  }

  // Should never happen if totalWeight is correct
  if (selected === undefined) {
    selected = table.entries[table.entries.length - 1]!;
  }

  let resolved: string | undefined;
  if (selected.value.kind === 'text') {
    resolved = selected.value.value;
  } else if (registry !== undefined) {
    const nested = lookupTable(registry, selected.value.tableKey);
    if (nested !== undefined) {
      const nestedResult = rollOnTable(nested, rng); // no further recursion
      if (nestedResult.entry.value.kind === 'text') {
        resolved = nestedResult.entry.value.value;
      }
    }
  }

  return { roll, entry: selected, ...(resolved !== undefined ? { resolved } : {}) };
}

/**
 * Look up a table by key in the registry and roll on it.
 * Throws if the key is not registered.
 */
export function rollOnRegistry(
  registry: TableRegistry,
  key: string,
  rng: Rng = defaultRng,
): TableResult {
  const table = lookupTable(registry, key);
  if (table === undefined) {
    throw new Error(`Table "${key}" is not registered.`);
  }
  return rollOnTable(table, rng, registry);
}

/**
 * Convenience builder for creating a table definition.
 * Entries may omit `weight` (defaults to 1) and may use a shorthand value string.
 */
export function buildTable(
  key: string,
  name: string,
  entries: Array<{
    label?: string;
    weight?: number;
    value: TableResultValue | string;
  }>,
): Omit<Table, 'totalWeight'> {
  return {
    key,
    name,
    entries: entries.map((e) => ({
      weight: e.weight ?? 1,
      ...(e.label !== undefined ? { label: e.label } : {}),
      value: typeof e.value === 'string' ? { kind: 'text', value: e.value } : e.value,
    })),
  };
}
