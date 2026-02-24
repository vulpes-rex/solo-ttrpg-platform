export type ThreadStatus = 'active' | 'resolved' | 'suspended';

export interface LogEntry {
  id: string;
  /** ISO-8601 timestamp */
  timestamp: string;
  text: string;
}

export interface Character {
  id: string;
  name: string;
  description: string;
  tags: string[];
  notes: string;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  notes: string;
}

export interface Thread {
  id: string;
  description: string;
  status: ThreadStatus;
}

export interface Session {
  id: string;
  /** ISO-8601 date string */
  date: string;
  log: LogEntry[];
}

export interface Campaign {
  id: string;
  name: string;
  /** Mythic GME Chaos Factor (1–9) */
  chaosFactor: number;
  sessions: Session[];
  characters: Character[];
  locations: Location[];
  threads: Thread[];
  /** ISO-8601 */
  createdAt: string;
  /** ISO-8601 */
  updatedAt: string;
}
