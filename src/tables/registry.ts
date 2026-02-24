import { type Table, type TableRegistry } from './types.js';

export function createRegistry(): TableRegistry {
  return { tables: {} };
}

/**
 * Register a table in the registry.
 * Computes totalWeight from the entries.
 * Returns a new registry (pure function).
 */
export function registerTable(
  registry: TableRegistry,
  table: Omit<Table, 'totalWeight'>,
): TableRegistry {
  const totalWeight = table.entries.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight <= 0) {
    throw new Error(`Table "${table.key}" has no entries or all weights are zero.`);
  }
  const fullTable: Table = { ...table, totalWeight };
  return {
    tables: { ...registry.tables, [table.key]: fullTable },
  };
}

export function lookupTable(registry: TableRegistry, key: string): Table | undefined {
  return registry.tables[key];
}
