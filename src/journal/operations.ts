import {
  type Campaign,
  type Character,
  type Location,
  type LogEntry,
  type Session,
  type Thread,
  type ThreadStatus,
} from './types.js';

// ── Internal helpers ──────────────────────────────────────────────────────────

function generateId(): string {
  // Simple ID: timestamp + random base-36 suffix — unique enough for in-process use
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function now(): string {
  return new Date().toISOString();
}

function touch(campaign: Campaign): Campaign {
  return { ...campaign, updatedAt: now() };
}

// ── Campaign ──────────────────────────────────────────────────────────────────

/**
 * Create a new Campaign with default state.
 * Chaos Factor starts at 5 (middle ground).
 */
export function createCampaign(name: string, id: string = generateId()): Campaign {
  const ts = now();
  return {
    id,
    name,
    chaosFactor: 5,
    sessions: [],
    characters: [],
    locations: [],
    threads: [],
    createdAt: ts,
    updatedAt: ts,
  };
}

/**
 * Adjust the Chaos Factor by ±1, clamped to [1, 9].
 */
export function updateChaosFactor(campaign: Campaign, delta: -1 | 1): Campaign {
  const next = Math.max(1, Math.min(9, campaign.chaosFactor + delta));
  return touch({ ...campaign, chaosFactor: next });
}

// ── Sessions ──────────────────────────────────────────────────────────────────

/**
 * Add a new empty session to the campaign.
 */
export function addSession(
  campaign: Campaign,
  date: string = new Date().toISOString().slice(0, 10),
  id: string = generateId(),
): Campaign {
  const session: Session = { id, date, log: [] };
  return touch({ ...campaign, sessions: [...campaign.sessions, session] });
}

/**
 * Append a log entry to the specified session.
 */
export function addLogEntry(
  campaign: Campaign,
  sessionId: string,
  text: string,
  id: string = generateId(),
): Campaign {
  const entry: LogEntry = { id, timestamp: now(), text };
  const sessions = campaign.sessions.map((s) =>
    s.id === sessionId ? { ...s, log: [...s.log, entry] } : s,
  );
  return touch({ ...campaign, sessions });
}

/**
 * Look up a session by ID.
 */
export function getSession(campaign: Campaign, sessionId: string): Session | undefined {
  return campaign.sessions.find((s) => s.id === sessionId);
}

// ── Characters ────────────────────────────────────────────────────────────────

export function addCharacter(
  campaign: Campaign,
  data: Omit<Character, 'id'>,
  id: string = generateId(),
): Campaign {
  const character: Character = { ...data, id };
  return touch({ ...campaign, characters: [...campaign.characters, character] });
}

export function updateCharacter(
  campaign: Campaign,
  characterId: string,
  patch: Partial<Omit<Character, 'id'>>,
): Campaign {
  const characters = campaign.characters.map((c) =>
    c.id === characterId ? { ...c, ...patch } : c,
  );
  return touch({ ...campaign, characters });
}

export function removeCharacter(campaign: Campaign, characterId: string): Campaign {
  return touch({
    ...campaign,
    characters: campaign.characters.filter((c) => c.id !== characterId),
  });
}

export function findCharacter(campaign: Campaign, characterId: string): Character | undefined {
  return campaign.characters.find((c) => c.id === characterId);
}

// ── Locations ─────────────────────────────────────────────────────────────────

export function addLocation(
  campaign: Campaign,
  data: Omit<Location, 'id'>,
  id: string = generateId(),
): Campaign {
  const location: Location = { ...data, id };
  return touch({ ...campaign, locations: [...campaign.locations, location] });
}

export function updateLocation(
  campaign: Campaign,
  locationId: string,
  patch: Partial<Omit<Location, 'id'>>,
): Campaign {
  const locations = campaign.locations.map((l) =>
    l.id === locationId ? { ...l, ...patch } : l,
  );
  return touch({ ...campaign, locations });
}

// ── Threads ───────────────────────────────────────────────────────────────────

export function addThread(
  campaign: Campaign,
  description: string,
  id: string = generateId(),
): Campaign {
  const thread: Thread = { id, description, status: 'active' };
  return touch({ ...campaign, threads: [...campaign.threads, thread] });
}

export function updateThread(
  campaign: Campaign,
  threadId: string,
  patch: Partial<Omit<Thread, 'id'>>,
): Campaign {
  const threads = campaign.threads.map((t) =>
    t.id === threadId ? { ...t, ...patch } : t,
  );
  return touch({ ...campaign, threads });
}

export function resolveThread(campaign: Campaign, threadId: string): Campaign {
  return updateThread(campaign, threadId, { status: 'resolved' as ThreadStatus });
}

export function getActiveThreads(campaign: Campaign): Thread[] {
  return campaign.threads.filter((t) => t.status === 'active');
}
