import { describe, it, expect } from 'vitest';
import {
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
} from '../../src/journal/operations.js';

describe('createCampaign', () => {
  it('initializes with chaosFactor 5', () => {
    const c = createCampaign('Test');
    expect(c.chaosFactor).toBe(5);
  });

  it('initializes with empty collections', () => {
    const c = createCampaign('Test');
    expect(c.sessions).toHaveLength(0);
    expect(c.characters).toHaveLength(0);
    expect(c.locations).toHaveLength(0);
    expect(c.threads).toHaveLength(0);
  });

  it('accepts a custom id', () => {
    const c = createCampaign('Test', 'my-id');
    expect(c.id).toBe('my-id');
  });

  it('sets createdAt and updatedAt to the same timestamp', () => {
    const c = createCampaign('Test');
    expect(c.createdAt).toBe(c.updatedAt);
  });
});

describe('updateChaosFactor', () => {
  it('increments by 1', () => {
    const c = createCampaign('Test');
    expect(updateChaosFactor(c, 1).chaosFactor).toBe(6);
  });

  it('decrements by 1', () => {
    const c = createCampaign('Test');
    expect(updateChaosFactor(c, -1).chaosFactor).toBe(4);
  });

  it('clamps at maximum 9', () => {
    const c = { ...createCampaign('Test'), chaosFactor: 9 };
    expect(updateChaosFactor(c, 1).chaosFactor).toBe(9);
  });

  it('clamps at minimum 1', () => {
    const c = { ...createCampaign('Test'), chaosFactor: 1 };
    expect(updateChaosFactor(c, -1).chaosFactor).toBe(1);
  });
});

describe('addSession / addLogEntry / getSession', () => {
  it('addSession creates a session with default date', () => {
    const c = createCampaign('Test');
    const c2 = addSession(c);
    expect(c2.sessions).toHaveLength(1);
  });

  it('addLogEntry appends to the correct session', () => {
    const c = addSession(createCampaign('Test'), '2024-01-01', 'sess-1');
    const c2 = addLogEntry(c, 'sess-1', 'First entry');
    expect(c2.sessions[0]!.log).toHaveLength(1);
    expect(c2.sessions[0]!.log[0]!.text).toBe('First entry');
  });

  it('getSession returns the correct session', () => {
    const c = addSession(createCampaign('Test'), '2024-01-01', 'sess-1');
    const s = getSession(c, 'sess-1');
    expect(s).toBeDefined();
    expect(s!.id).toBe('sess-1');
  });

  it('getSession returns undefined for unknown id', () => {
    expect(getSession(createCampaign('Test'), 'nope')).toBeUndefined();
  });
});

describe('Character operations', () => {
  const base = createCampaign('Test');

  it('addCharacter adds a character', () => {
    const c = addCharacter(base, { name: 'Aria', description: 'Elf', tags: [], notes: '' });
    expect(c.characters).toHaveLength(1);
    expect(c.characters[0]!.name).toBe('Aria');
  });

  it('addCharacter uses supplied id', () => {
    const c = addCharacter(base, { name: 'Aria', description: '', tags: [], notes: '' }, 'char-1');
    expect(c.characters[0]!.id).toBe('char-1');
  });

  it('updateCharacter patches fields', () => {
    const c = addCharacter(base, { name: 'Aria', description: '', tags: [], notes: '' }, 'c1');
    const c2 = updateCharacter(c, 'c1', { notes: 'Updated' });
    expect(c2.characters[0]!.notes).toBe('Updated');
    expect(c2.characters[0]!.name).toBe('Aria');
  });

  it('removeCharacter removes the character', () => {
    const c = addCharacter(base, { name: 'Aria', description: '', tags: [], notes: '' }, 'c1');
    const c2 = removeCharacter(c, 'c1');
    expect(c2.characters).toHaveLength(0);
  });

  it('findCharacter returns the character', () => {
    const c = addCharacter(base, { name: 'Aria', description: '', tags: [], notes: '' }, 'c1');
    expect(findCharacter(c, 'c1')!.name).toBe('Aria');
  });

  it('findCharacter returns undefined for missing id', () => {
    expect(findCharacter(base, 'nope')).toBeUndefined();
  });

  it('all operations are pure — original campaign unchanged', () => {
    const original = createCampaign('Immutable');
    addCharacter(original, { name: 'X', description: '', tags: [], notes: '' });
    expect(original.characters).toHaveLength(0);
  });
});

describe('Location operations', () => {
  it('addLocation adds a location', () => {
    const c = createCampaign('Test');
    const c2 = addLocation(c, { name: 'Tavern', description: 'A cozy inn', notes: '' });
    expect(c2.locations).toHaveLength(1);
  });

  it('updateLocation patches fields', () => {
    const c = addLocation(createCampaign('Test'), { name: 'Tavern', description: '', notes: '' }, 'loc-1');
    const c2 = updateLocation(c, 'loc-1', { notes: 'Smells of ale' });
    expect(c2.locations[0]!.notes).toBe('Smells of ale');
  });
});

describe('Thread operations', () => {
  it('addThread creates an active thread', () => {
    const c = addThread(createCampaign('Test'), 'Find the artifact');
    expect(c.threads[0]!.status).toBe('active');
  });

  it('resolveThread sets status to resolved', () => {
    const c = addThread(createCampaign('Test'), 'Find the artifact', 't1');
    const c2 = resolveThread(c, 't1');
    expect(c2.threads[0]!.status).toBe('resolved');
  });

  it('getActiveThreads returns only active threads', () => {
    let c = createCampaign('Test');
    c = addThread(c, 'Active quest', 't1');
    c = addThread(c, 'Done quest', 't2');
    c = resolveThread(c, 't2');
    const active = getActiveThreads(c);
    expect(active).toHaveLength(1);
    expect(active[0]!.id).toBe('t1');
  });

  it('updateThread patches thread fields', () => {
    const c = addThread(createCampaign('Test'), 'Quest', 't1');
    const c2 = updateThread(c, 't1', { status: 'suspended' });
    expect(c2.threads[0]!.status).toBe('suspended');
  });
});
