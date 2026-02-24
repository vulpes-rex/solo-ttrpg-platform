import { describe, it, expect } from 'vitest';
import { generateRandomEvent, ACTION_TABLE, SUBJECT_TABLE } from '../../src/oracle/events.js';
import { createSeededRng } from '../../src/rng/rng.js';

describe('generateRandomEvent', () => {
  it('returns an action and subject string', () => {
    const result = generateRandomEvent(createSeededRng(1));
    expect(typeof result.action).toBe('string');
    expect(typeof result.subject).toBe('string');
    expect(result.action.length).toBeGreaterThan(0);
    expect(result.subject.length).toBeGreaterThan(0);
  });

  it('roll values are in [1, 100]', () => {
    const result = generateRandomEvent(createSeededRng(99));
    expect(result.actionRoll).toBeGreaterThanOrEqual(1);
    expect(result.actionRoll).toBeLessThanOrEqual(100);
    expect(result.subjectRoll).toBeGreaterThanOrEqual(1);
    expect(result.subjectRoll).toBeLessThanOrEqual(100);
  });

  it('action comes from ACTION_TABLE', () => {
    const result = generateRandomEvent(createSeededRng(5));
    expect(ACTION_TABLE).toContain(result.action);
  });

  it('subject comes from SUBJECT_TABLE', () => {
    const result = generateRandomEvent(createSeededRng(5));
    expect(SUBJECT_TABLE).toContain(result.subject);
  });

  it('ACTION_TABLE has 100 entries', () => {
    expect(ACTION_TABLE).toHaveLength(100);
  });

  it('SUBJECT_TABLE has 100 entries', () => {
    expect(SUBJECT_TABLE).toHaveLength(100);
  });
});
