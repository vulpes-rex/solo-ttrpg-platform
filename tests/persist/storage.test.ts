import { describe, it, expect, afterEach } from 'vitest';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { rm, mkdir } from 'node:fs/promises';
import {
  saveCampaign,
  loadCampaign,
  deleteCampaign,
  listCampaigns,
  campaignFilePath,
  saveCampaignToDir,
} from '../../src/persist/storage.js';
import { createCampaign, addSession, addCharacter } from '../../src/journal/operations.js';

// Each test gets its own temp dir so they don't interfere
function tempDir(): string {
  return join(tmpdir(), `solo-play-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

describe('saveCampaign / loadCampaign', () => {
  const dirs: string[] = [];
  afterEach(async () => {
    for (const d of dirs.splice(0)) {
      await rm(d, { recursive: true, force: true });
    }
  });

  it('round-trips a campaign through JSON', async () => {
    const dir = tempDir();
    dirs.push(dir);
    await mkdir(dir, { recursive: true });

    const original = createCampaign('The Dark Below', 'camp-1');
    const path = join(dir, 'camp-1.json');
    await saveCampaign(original, path);
    const loaded = await loadCampaign(path);

    expect(loaded.id).toBe('camp-1');
    expect(loaded.name).toBe('The Dark Below');
    expect(loaded.chaosFactor).toBe(5);
  });

  it('saves nested data (sessions, characters)', async () => {
    const dir = tempDir();
    dirs.push(dir);
    await mkdir(dir, { recursive: true });

    let campaign = createCampaign('Adventures', 'camp-2');
    campaign = addSession(campaign, '2024-01-01', 'sess-1');
    campaign = addCharacter(campaign, { name: 'Hero', description: '', tags: [], notes: '' }, 'char-1');

    const path = join(dir, 'camp-2.json');
    await saveCampaign(campaign, path);
    const loaded = await loadCampaign(path);

    expect(loaded.sessions).toHaveLength(1);
    expect(loaded.sessions[0]!.id).toBe('sess-1');
    expect(loaded.characters[0]!.name).toBe('Hero');
  });

  it('saveCampaign creates missing parent directories', async () => {
    const dir = tempDir();
    dirs.push(dir);
    const nestedPath = join(dir, 'sub', 'deep', 'camp.json');

    const campaign = createCampaign('Test', 'camp-3');
    await saveCampaign(campaign, nestedPath);
    const loaded = await loadCampaign(nestedPath);
    expect(loaded.id).toBe('camp-3');
  });

  it('loadCampaign throws on missing file', async () => {
    await expect(loadCampaign('/nonexistent/path/file.json')).rejects.toThrow();
  });

  it('loadCampaign throws on invalid JSON content', async () => {
    const dir = tempDir();
    dirs.push(dir);
    await mkdir(dir, { recursive: true });
    const { writeFile } = await import('node:fs/promises');
    const path = join(dir, 'bad.json');
    await writeFile(path, '{"not":"a campaign"}', 'utf-8');
    await expect(loadCampaign(path)).rejects.toThrow('valid Campaign');
  });
});

describe('deleteCampaign', () => {
  it('removes the file from disk', async () => {
    const dir = tempDir();
    await mkdir(dir, { recursive: true });
    const path = join(dir, 'temp.json');
    await saveCampaign(createCampaign('Temp', 'tmp'), path);
    await deleteCampaign(path);
    await expect(loadCampaign(path)).rejects.toThrow();
    await rm(dir, { recursive: true, force: true });
  });

  it('throws when file does not exist', async () => {
    await expect(deleteCampaign('/nonexistent/file.json')).rejects.toThrow();
  });
});

describe('saveCampaignToDir / campaignFilePath', () => {
  it('campaignFilePath returns id.json inside dir', () => {
    const p = campaignFilePath('/saves', 'my-id');
    expect(p.replace(/\\/g, '/')).toBe('/saves/my-id.json');
  });

  it('saveCampaignToDir saves to dir/<id>.json and returns the path', async () => {
    const dir = tempDir();
    await mkdir(dir, { recursive: true });

    const campaign = createCampaign('Quick Save', 'qs-1');
    const savedPath = await saveCampaignToDir(campaign, dir);

    expect(savedPath).toContain('qs-1.json');
    const loaded = await loadCampaign(savedPath);
    expect(loaded.name).toBe('Quick Save');

    await rm(dir, { recursive: true, force: true });
  });
});

describe('listCampaigns', () => {
  it('returns empty array for a missing directory', async () => {
    const result = await listCampaigns('/totally/fake/dir/12345');
    expect(result).toEqual([]);
  });

  it('lists saved campaigns with summaries', async () => {
    const dir = tempDir();
    await mkdir(dir, { recursive: true });

    let c1 = createCampaign('Campaign A', 'a');
    c1 = addSession(c1, '2024-01-01', 's1');
    await saveCampaignToDir(c1, dir);

    const c2 = createCampaign('Campaign B', 'b');
    await saveCampaignToDir(c2, dir);

    const list = await listCampaigns(dir);
    expect(list).toHaveLength(2);
    const names = list.map((s) => s.name);
    expect(names).toContain('Campaign A');
    expect(names).toContain('Campaign B');

    const a = list.find((s) => s.id === 'a')!;
    expect(a.sessionCount).toBe(1);
    expect(a.filePath).toContain('a.json');

    await rm(dir, { recursive: true, force: true });
  });

  it('skips non-JSON files silently', async () => {
    const dir = tempDir();
    await mkdir(dir, { recursive: true });
    const { writeFile } = await import('node:fs/promises');
    await writeFile(join(dir, 'notes.txt'), 'some notes', 'utf-8');
    await saveCampaignToDir(createCampaign('Only One', 'o1'), dir);

    const list = await listCampaigns(dir);
    expect(list).toHaveLength(1);

    await rm(dir, { recursive: true, force: true });
  });

  it('returns campaigns sorted by updatedAt descending', async () => {
    const dir = tempDir();
    await mkdir(dir, { recursive: true });

    const c1 = { ...createCampaign('Old', 'old'), updatedAt: '2023-01-01T00:00:00.000Z' };
    const c2 = { ...createCampaign('New', 'new'), updatedAt: '2024-06-01T00:00:00.000Z' };
    await saveCampaignToDir(c1, dir);
    await saveCampaignToDir(c2, dir);

    const list = await listCampaigns(dir);
    expect(list[0]!.id).toBe('new');
    expect(list[1]!.id).toBe('old');

    await rm(dir, { recursive: true, force: true });
  });
});
