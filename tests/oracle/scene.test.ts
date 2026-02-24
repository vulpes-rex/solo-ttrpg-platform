import { describe, it, expect } from 'vitest';
import { checkScene } from '../../src/oracle/scene.js';
import { SceneOutcome } from '../../src/oracle/types.js';
import { createSeededRng } from '../../src/rng/rng.js';

describe('checkScene', () => {
  it('returns a SceneResult with roll in [1, 10]', () => {
    const result = checkScene(5, createSeededRng(1));
    expect(result.roll).toBeGreaterThanOrEqual(1);
    expect(result.roll).toBeLessThanOrEqual(10);
  });

  it('returns Proceeds when roll > chaos', () => {
    // At chaos 1, any roll >= 2 is Proceeds — seed until we get one
    let found = false;
    for (let s = 0; s < 100; s++) {
      const r = checkScene(1, createSeededRng(s));
      if (r.roll > 1) {
        expect(r.outcome).toBe(SceneOutcome.Proceeds);
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('returns Interrupted when roll < chaos', () => {
    // At chaos 9, any roll 1–8 is Interrupted
    let found = false;
    for (let s = 0; s < 100; s++) {
      const r = checkScene(9, createSeededRng(s));
      if (r.roll < 9) {
        expect(r.outcome).toBe(SceneOutcome.Interrupted);
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('returns Altered when roll === chaos', () => {
    // Brute-force find a seed where roll === 5 at chaos 5
    let found = false;
    for (let s = 0; s < 500; s++) {
      const r = checkScene(5, createSeededRng(s));
      if (r.roll === 5) {
        expect(r.outcome).toBe(SceneOutcome.Altered);
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('throws RangeError for invalid chaos factor', () => {
    expect(() => checkScene(0)).toThrow(RangeError);
    expect(() => checkScene(10)).toThrow(RangeError);
  });

  it('at chaos 9, majority of scenes are Interrupted or Altered', () => {
    let notProceeds = 0;
    for (let s = 0; s < 200; s++) {
      const r = checkScene(9, createSeededRng(s));
      if (r.outcome !== SceneOutcome.Proceeds) notProceeds++;
    }
    // roll <= 9 (always) is Interrupted or Altered, only roll = 10 Proceeds
    expect(notProceeds).toBeGreaterThan(150);
  });
});
