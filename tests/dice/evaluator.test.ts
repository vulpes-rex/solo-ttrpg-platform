import { describe, it, expect } from 'vitest';
import { evaluate } from '../../src/dice/evaluator.js';
import { parseDiceNotation } from '../../src/dice/parser.js';
import { createSeededRng } from '../../src/rng/rng.js';

describe('evaluate', () => {
  const rng = createSeededRng(42);

  it('returns a value in [1, sides] for 1d20', () => {
    const expr = parseDiceNotation('1d20');
    const result = evaluate(expr, createSeededRng(1));
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.total).toBeLessThanOrEqual(20);
    expect(result.dice).toHaveLength(1);
  });

  it('applies positive modifier', () => {
    const expr = parseDiceNotation('1d1+5');
    const result = evaluate(expr, rng);
    expect(result.total).toBe(6); // 1d1 always rolls 1
    expect(result.modifier).toBe(5);
  });

  it('applies negative modifier', () => {
    const expr = parseDiceNotation('1d1-1');
    const result = evaluate(expr, rng);
    expect(result.total).toBe(0);
  });

  it('keeps highest 3 of 4d6 (kh3)', () => {
    const expr = parseDiceNotation('4d6kh3');
    const result = evaluate(expr, createSeededRng(7));
    expect(result.dice).toHaveLength(4);
    expect(result.keptValues).toHaveLength(3);

    const allValues = result.dice.map((d) => d.value).sort((a, b) => b - a);
    expect(result.keptValues.sort((a, b) => b - a)).toEqual(allValues.slice(0, 3));
  });

  it('drops lowest 1 of 3d6 (dl1)', () => {
    const expr = parseDiceNotation('3d6dl1');
    const result = evaluate(expr, createSeededRng(3));
    expect(result.dice).toHaveLength(3);
    expect(result.keptValues).toHaveLength(2);

    const sorted = result.dice.map((d) => d.value).sort((a, b) => a - b);
    expect(result.keptValues.sort((a, b) => a - b)).toEqual(sorted.slice(1));
  });

  it('total equals sum(keptValues) + modifier', () => {
    for (let seed = 0; seed < 20; seed++) {
      const expr = parseDiceNotation('3d6+2');
      const result = evaluate(expr, createSeededRng(seed));
      const expected = result.keptValues.reduce((s, v) => s + v, 0) + result.modifier;
      expect(result.total).toBe(expected);
    }
  });

  it('all dice are marked kept when no keep/drop rule', () => {
    const expr = parseDiceNotation('3d6');
    const result = evaluate(expr, createSeededRng(5));
    expect(result.dice.every((d) => d.kept)).toBe(true);
  });

  it('exactly one die is marked dropped for kh3 of 4d6', () => {
    const expr = parseDiceNotation('4d6kh3');
    const result = evaluate(expr, createSeededRng(9));
    const dropped = result.dice.filter((d) => !d.kept);
    expect(dropped).toHaveLength(1);
  });

  it('includes normalized expression string', () => {
    const expr = parseDiceNotation('2d6+3');
    const result = evaluate(expr, rng);
    expect(result.expression).toBe('2d6+3');
  });
});
