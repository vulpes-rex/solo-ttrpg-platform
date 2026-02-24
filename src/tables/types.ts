export type TableResultValue =
  | { kind: 'text'; value: string }
  | { kind: 'nested'; tableKey: string };

export interface TableEntry {
  weight: number;
  label?: string;
  value: TableResultValue;
}

export interface Table {
  key: string;
  name: string;
  entries: TableEntry[];
  /** Sum of all entry weights; computed on registration. */
  totalWeight: number;
}

export interface TableRegistry {
  tables: Record<string, Table>;
}

export interface TableResult {
  /** The weighted position rolled (1..totalWeight) */
  roll: number;
  entry: TableEntry;
  /** Resolved text value, following one level of nested references. */
  resolved?: string;
}
