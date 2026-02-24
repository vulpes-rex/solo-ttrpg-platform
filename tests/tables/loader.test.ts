import { describe, it, expect, afterEach } from 'vitest';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadTableFile, loadTableDir, addTableFile, TableLoadError } from '../../src/tables/loader.js';
import { createRegistry, lookupTable } from '../../src/tables/registry.js';
import { rollOnRegistry } from '../../src/tables/roller.js';
import { createSeededRng } from '../../src/rng/rng.js';

function tempDir(): string {
  return join(tmpdir(), `solo-play-loader-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

// ── loadTableFile ─────────────────────────────────────────────────────────────

describe('loadTableFile', () => {
  const dirs: string[] = [];
  afterEach(async () => {
    for (const d of dirs.splice(0)) {
      await rm(d, { recursive: true, force: true });
    }
  });

  async function write(dir: string, name: string, content: unknown): Promise<string> {
    const path = join(dir, name);
    await writeFile(path, JSON.stringify(content), 'utf-8');
    return path;
  }

  it('loads a single table object', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 'enc.json', {
      key: 'encounters',
      name: 'Encounters',
      entries: ['Goblin', 'Orc', 'Dragon'],
    });
    const tables = await loadTableFile(path);
    expect(tables).toHaveLength(1);
    expect(tables[0]!.key).toBe('encounters');
    expect(tables[0]!.entries).toHaveLength(3);
  });

  it('loads an array of tables', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 'multi.json', [
      { key: 'a', name: 'Table A', entries: ['x'] },
      { key: 'b', name: 'Table B', entries: ['y'] },
    ]);
    const tables = await loadTableFile(path);
    expect(tables).toHaveLength(2);
    expect(tables[0]!.key).toBe('a');
    expect(tables[1]!.key).toBe('b');
  });

  it('accepts string shorthand entries (weight=1)', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 't.json', {
      key: 'simple', name: 'Simple', entries: ['Alpha', 'Beta'],
    });
    const [table] = await loadTableFile(path);
    expect(table!.entries[0]!.weight).toBe(1);
    expect(table!.entries[0]!.value).toEqual({ kind: 'text', value: 'Alpha' });
  });

  it('accepts object entries with weight and label', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 't.json', {
      key: 'weighted', name: 'Weighted', entries: [
        { value: 'Common', weight: 9, label: 'Very common' },
        { value: 'Rare', weight: 1 },
      ],
    });
    const [table] = await loadTableFile(path);
    expect(table!.entries[0]!.weight).toBe(9);
    expect(table!.entries[0]!.label).toBe('Very common');
    expect(table!.entries[1]!.weight).toBe(1);
  });

  it('accepts ref entries for nested table references', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 't.json', {
      key: 'outer', name: 'Outer', entries: [
        { ref: 'inner-table', weight: 2, label: 'Sub' },
      ],
    });
    const [table] = await loadTableFile(path);
    expect(table!.entries[0]!.value).toEqual({ kind: 'nested', tableKey: 'inner-table' });
  });

  it('throws TableLoadError for missing file', async () => {
    await expect(loadTableFile('/nonexistent/path.json')).rejects.toThrow(TableLoadError);
  });

  it('throws TableLoadError for invalid JSON', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = join(dir, 'bad.json');
    await writeFile(path, 'not json', 'utf-8');
    await expect(loadTableFile(path)).rejects.toThrow(TableLoadError);
  });

  it('throws TableLoadError when "key" is missing', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 't.json', { name: 'No key', entries: ['x'] });
    await expect(loadTableFile(path)).rejects.toThrow(TableLoadError);
  });

  it('throws TableLoadError when entries array is empty', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 't.json', { key: 'empty', name: 'Empty', entries: [] });
    await expect(loadTableFile(path)).rejects.toThrow(TableLoadError);
  });

  it('throws TableLoadError for entry with invalid weight', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 't.json', {
      key: 'k', name: 'N', entries: [{ value: 'x', weight: -1 }],
    });
    await expect(loadTableFile(path)).rejects.toThrow(TableLoadError);
  });

  it('throws TableLoadError for entry with neither value nor ref', async () => {
    const dir = tempDir(); dirs.push(dir); await mkdir(dir, { recursive: true });
    const path = await write(dir, 't.json', {
      key: 'k', name: 'N', entries: [{ label: 'No value or ref' }],
    });
    await expect(loadTableFile(path)).rejects.toThrow(TableLoadError);
  });
});

// ── loadTableDir ──────────────────────────────────────────────────────────────

describe('loadTableDir', () => {
  it('returns empty registry for missing directory', async () => {
    const { registry, errors } = await loadTableDir('/fake/dir/99999', createRegistry());
    expect(Object.keys(registry.tables)).toHaveLength(0);
    expect(errors).toHaveLength(0);
  });

  it('loads all valid .json files in a directory', async () => {
    const dir = tempDir(); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'a.json'), JSON.stringify({ key: 'aaa', name: 'A', entries: ['x'] }), 'utf-8');
    await writeFile(join(dir, 'b.json'), JSON.stringify({ key: 'bbb', name: 'B', entries: ['y'] }), 'utf-8');

    const { registry, errors } = await loadTableDir(dir, createRegistry());
    expect(errors).toHaveLength(0);
    expect(lookupTable(registry, 'aaa')).toBeDefined();
    expect(lookupTable(registry, 'bbb')).toBeDefined();
    await rm(dir, { recursive: true, force: true });
  });

  it('skips non-JSON files silently', async () => {
    const dir = tempDir(); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'notes.txt'), 'ignore me', 'utf-8');
    await writeFile(join(dir, 'enc.json'), JSON.stringify({ key: 'enc', name: 'Enc', entries: ['x'] }), 'utf-8');

    const { registry, errors } = await loadTableDir(dir, createRegistry());
    expect(errors).toHaveLength(0);
    expect(Object.keys(registry.tables)).toHaveLength(1);
    await rm(dir, { recursive: true, force: true });
  });

  it('collects errors for bad files instead of throwing', async () => {
    const dir = tempDir(); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'bad.json'), 'invalid json!!!', 'utf-8');
    await writeFile(join(dir, 'good.json'), JSON.stringify({ key: 'g', name: 'Good', entries: ['x'] }), 'utf-8');

    const { registry, errors } = await loadTableDir(dir, createRegistry());
    expect(errors).toHaveLength(1);
    expect(errors[0]!.file).toBe('bad.json');
    expect(lookupTable(registry, 'g')).toBeDefined();
    await rm(dir, { recursive: true, force: true });
  });
});

// ── addTableFile ──────────────────────────────────────────────────────────────

describe('addTableFile', () => {
  it('loads and registers tables, returning the new registry', async () => {
    const dir = tempDir(); await mkdir(dir, { recursive: true });
    const path = join(dir, 'loot.json');
    await writeFile(path, JSON.stringify({
      key: 'loot', name: 'Loot', entries: ['Gold coin', 'Silver ring', 'Gem'],
    }), 'utf-8');

    const registry = await addTableFile(createRegistry(), path);
    expect(lookupTable(registry, 'loot')).toBeDefined();
    await rm(dir, { recursive: true, force: true });
  });

  it('loaded tables can be rolled on', async () => {
    const dir = tempDir(); await mkdir(dir, { recursive: true });
    const path = join(dir, 'colors.json');
    await writeFile(path, JSON.stringify({
      key: 'colors', name: 'Colors', entries: ['Red', 'Blue', 'Green'],
    }), 'utf-8');

    const registry = await addTableFile(createRegistry(), path);
    const result = rollOnRegistry(registry, 'colors', createSeededRng(42));
    expect(['Red', 'Blue', 'Green']).toContain(result.resolved);
    await rm(dir, { recursive: true, force: true });
  });
});
