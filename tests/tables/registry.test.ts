import { describe, it, expect } from 'vitest';
import { createRegistry, registerTable, lookupTable } from '../../src/tables/registry.js';
import { buildTable } from '../../src/tables/roller.js';

describe('createRegistry', () => {
  it('creates an empty registry', () => {
    const r = createRegistry();
    expect(r.tables).toEqual({});
  });
});

describe('registerTable', () => {
  it('adds a table to the registry', () => {
    const r = createRegistry();
    const t = buildTable('foo', 'Foo', [{ value: 'bar' }]);
    const r2 = registerTable(r, t);
    expect(r2.tables['foo']).toBeDefined();
  });

  it('computes totalWeight correctly', () => {
    const r = createRegistry();
    const t = buildTable('foo', 'Foo', [
      { weight: 3, value: 'a' },
      { weight: 7, value: 'b' },
    ]);
    const r2 = registerTable(r, t);
    expect(r2.tables['foo']!.totalWeight).toBe(10);
  });

  it('is pure — original registry is unchanged', () => {
    const r1 = createRegistry();
    const t = buildTable('foo', 'Foo', [{ value: 'x' }]);
    registerTable(r1, t);
    expect(r1.tables['foo']).toBeUndefined();
  });

  it('throws when table has no entries', () => {
    const r = createRegistry();
    expect(() =>
      registerTable(r, { key: 'empty', name: 'Empty', entries: [] }),
    ).toThrow();
  });
});

describe('lookupTable', () => {
  it('returns undefined for unknown key', () => {
    expect(lookupTable(createRegistry(), 'nope')).toBeUndefined();
  });

  it('returns the table for a registered key', () => {
    const t = buildTable('x', 'X', [{ value: 'y' }]);
    const r = registerTable(createRegistry(), t);
    const found = lookupTable(r, 'x');
    expect(found).toBeDefined();
    expect(found!.key).toBe('x');
  });
});
