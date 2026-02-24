import { describe, it, expect } from 'vitest';
import { roll, rollD100, rollD10 } from '../../src/dice/notation.js';
import { createSeededRng } from '../../src/rng/rng.js';

describe('roll', () => {
  it('returns a RollResult for a valid notation string', () => {
    const result = roll('2d6+1', createSeededRng(42));
    expect(result.total).toBeGreaterThanOrEqual(3);  // min: 2*1+1
    expect(result.total).toBeLessThanOrEqual(13);    // max: 2*6+1
  });
});

describe('rollD100', () => {
  it('returns an integer in [1, 100]', () => {
    const rng = createSeededRng(10);
    for (let i = 0; i < 50; i++) {
      const v = rollD100(rng);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(100);
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});

describe('rollD10', () => {
  it('returns an integer in [1, 10]', () => {
    const rng = createSeededRng(99);
    for (let i = 0; i < 50; i++) {
      const v = rollD10(rng);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(10);
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});
