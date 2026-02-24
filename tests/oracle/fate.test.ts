import { describe, it, expect } from 'vitest';
import { askOracle } from '../../src/oracle/fate.js';
import { Likelihood, YesNo } from '../../src/oracle/types.js';
import { createSeededRng } from '../../src/rng/rng.js';

describe('askOracle', () => {
  it('returns a valid OracleResult structure', () => {
    const result = askOracle(Likelihood.FiftyFifty, 5, createSeededRng(1));
    expect(result).toHaveProperty('roll');
    expect(result).toHaveProperty('answer');
    expect(result).toHaveProperty('isExceptional');
    expect(result).toHaveProperty('randomEvent');
    expect(result.roll).toBeGreaterThanOrEqual(1);
    expect(result.roll).toBeLessThanOrEqual(100);
  });

  it('SureThing at chaos 9 returns Yes most of the time', () => {
    let yesCount = 0;
    for (let seed = 0; seed < 200; seed++) {
      const r = askOracle(Likelihood.SureThing, 9, createSeededRng(seed));
      if (r.answer === YesNo.Yes || r.answer === YesNo.ExceptionalYes) yesCount++;
    }
    // threshold is 99 at chaos 9 / SureThing — nearly always Yes
    expect(yesCount).toBeGreaterThan(160);
  });

  it('Impossible at chaos 1 returns No most of the time', () => {
    let noCount = 0;
    for (let seed = 0; seed < 200; seed++) {
      const r = askOracle(Likelihood.Impossible, 1, createSeededRng(seed));
      if (r.answer === YesNo.No || r.answer === YesNo.ExceptionalNo) noCount++;
    }
    // threshold is 0 at chaos 1 / Impossible — always No
    expect(noCount).toBe(200);
  });

  it('isExceptional is true when answer is ExceptionalYes or ExceptionalNo', () => {
    for (let seed = 0; seed < 500; seed++) {
      const r = askOracle(Likelihood.FiftyFifty, 5, createSeededRng(seed));
      const isExceptionalAnswer =
        r.answer === YesNo.ExceptionalYes || r.answer === YesNo.ExceptionalNo;
      expect(r.isExceptional).toBe(isExceptionalAnswer);
    }
  });

  it('randomEvent is true only when isExceptional is true', () => {
    for (let seed = 0; seed < 500; seed++) {
      const r = askOracle(Likelihood.FiftyFifty, 5, createSeededRng(seed));
      if (r.randomEvent) {
        expect(r.isExceptional).toBe(true);
      }
    }
  });

  it('throws RangeError when chaosFactor is out of range', () => {
    expect(() => askOracle(Likelihood.FiftyFifty, 0)).toThrow(RangeError);
    expect(() => askOracle(Likelihood.FiftyFifty, 10)).toThrow(RangeError);
    expect(() => askOracle(Likelihood.FiftyFifty, 1.5)).toThrow(RangeError);
  });

  it('FiftyFifty at chaos 5 is roughly 50% Yes', () => {
    let yesCount = 0;
    const N = 1000;
    for (let seed = 0; seed < N; seed++) {
      const r = askOracle(Likelihood.FiftyFifty, 5, createSeededRng(seed));
      if (r.answer === YesNo.Yes || r.answer === YesNo.ExceptionalYes) yesCount++;
    }
    // threshold = 50, so expect ~50% ± 5%
    expect(yesCount).toBeGreaterThan(N * 0.44);
    expect(yesCount).toBeLessThan(N * 0.56);
  });
});
