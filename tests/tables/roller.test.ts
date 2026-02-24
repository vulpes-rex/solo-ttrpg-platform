import { describe, it, expect } from 'vitest';
import { buildTable, rollOnTable, rollOnRegistry } from '../../src/tables/roller.js';
import { createRegistry, registerTable } from '../../src/tables/registry.js';
import { createSeededRng } from '../../src/rng/rng.js';

describe('buildTable', () => {
  it('creates a table with default weight of 1', () => {
    const t = buildTable('test', 'Test', [{ value: 'a' }, { value: 'b' }]);
    expect(t.entries[0]!.weight).toBe(1);
    expect(t.entries[1]!.weight).toBe(1);
  });

  it('converts string shorthand to text result value', () => {
    const t = buildTable('test', 'Test', [{ value: 'Hello' }]);
    expect(t.entries[0]!.value).toEqual({ kind: 'text', value: 'Hello' });
  });
});

describe('rollOnTable', () => {
  it('returns an entry from the table', () => {
    const t = buildTable('colors', 'Colors', [
      { value: 'Red' },
      { value: 'Blue' },
      { value: 'Green' },
    ]);
    const registered = registerTable(createRegistry(), t);
    const table = registered.tables['colors']!;
    const result = rollOnTable(table, createSeededRng(1));
    expect(['Red', 'Blue', 'Green']).toContain(result.resolved);
  });

  it('resolved is set for text entries', () => {
    const t = buildTable('simple', 'Simple', [{ value: 'Only entry' }]);
    const reg = registerTable(createRegistry(), t);
    const result = rollOnTable(reg.tables['simple']!, createSeededRng(1));
    expect(result.resolved).toBe('Only entry');
  });

  it('respects weights: heavier entry is hit proportionally more', () => {
    // 90% vs 10% split
    const t = buildTable('weighted', 'Weighted', [
      { weight: 90, value: 'Common' },
      { weight: 10, value: 'Rare' },
    ]);
    const reg = registerTable(createRegistry(), t);
    const table = reg.tables['weighted']!;

    let commonCount = 0;
    const N = 1000;
    for (let seed = 0; seed < N; seed++) {
      const r = rollOnTable(table, createSeededRng(seed));
      if (r.resolved === 'Common') commonCount++;
    }
    // Expect ~90% common, allow ±5%
    expect(commonCount).toBeGreaterThan(N * 0.84);
    expect(commonCount).toBeLessThan(N * 0.96);
  });

  it('resolves one level of nested table reference', () => {
    const inner = buildTable('inner', 'Inner', [{ value: 'Nested result' }]);
    const outer = buildTable('outer', 'Outer', [
      { value: { kind: 'nested', tableKey: 'inner' } },
    ]);
    let registry = createRegistry();
    registry = registerTable(registry, inner);
    registry = registerTable(registry, outer);

    const result = rollOnTable(registry.tables['outer']!, createSeededRng(1), registry);
    expect(result.resolved).toBe('Nested result');
  });
});

describe('rollOnRegistry', () => {
  it('throws when key is not registered', () => {
    const registry = createRegistry();
    expect(() => rollOnRegistry(registry, 'missing')).toThrow('missing');
  });

  it('rolls on a registered table by key', () => {
    const t = buildTable('encounter', 'Encounter', [
      { value: 'Goblin' },
      { value: 'Orc' },
    ]);
    const registry = registerTable(createRegistry(), t);
    const result = rollOnRegistry(registry, 'encounter', createSeededRng(42));
    expect(['Goblin', 'Orc']).toContain(result.resolved);
  });
});
