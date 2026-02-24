import { describe, it, expect } from 'vitest';
import { parseDiceNotation } from '../../src/dice/parser.js';
import { DiceParseError } from '../../src/dice/types.js';

describe('parseDiceNotation', () => {
  it('parses bare die: d20', () => {
    const r = parseDiceNotation('d20');
    expect(r.count).toBe(1);
    expect(r.sides).toBe(20);
    expect(r.modifier).toBe(0);
    expect(r.keepDrop).toBeUndefined();
  });

  it('parses count+sides: 2d6', () => {
    const r = parseDiceNotation('2d6');
    expect(r.count).toBe(2);
    expect(r.sides).toBe(6);
    expect(r.modifier).toBe(0);
  });

  it('parses positive modifier: 2d6+3', () => {
    const r = parseDiceNotation('2d6+3');
    expect(r.modifier).toBe(3);
  });

  it('parses negative modifier: 2d6-1', () => {
    const r = parseDiceNotation('2d6-1');
    expect(r.modifier).toBe(-1);
  });

  it('parses keep-highest: 4d6kh3', () => {
    const r = parseDiceNotation('4d6kh3');
    expect(r.keepDrop).toEqual({ mode: 'kh', count: 3 });
  });

  it('parses keep-lowest: 4d6kl1', () => {
    const r = parseDiceNotation('4d6kl1');
    expect(r.keepDrop).toEqual({ mode: 'kl', count: 1 });
  });

  it('parses drop-highest: 4d6dh1', () => {
    const r = parseDiceNotation('4d6dh1');
    expect(r.keepDrop).toEqual({ mode: 'dh', count: 1 });
  });

  it('parses drop-lowest: 3d6dl1', () => {
    const r = parseDiceNotation('3d6dl1');
    expect(r.keepDrop).toEqual({ mode: 'dl', count: 1 });
  });

  it('parses d100', () => {
    const r = parseDiceNotation('d100');
    expect(r.sides).toBe(100);
  });

  it('stores the raw notation', () => {
    const r = parseDiceNotation('2d6+3');
    expect(r.raw).toBe('2d6+3');
  });

  it('is case-insensitive', () => {
    const r = parseDiceNotation('4D6KH3');
    expect(r.keepDrop).toEqual({ mode: 'kh', count: 3 });
  });

  it('throws DiceParseError for invalid notation', () => {
    expect(() => parseDiceNotation('abc')).toThrow(DiceParseError);
    expect(() => parseDiceNotation('2x6')).toThrow(DiceParseError);
    expect(() => parseDiceNotation('')).toThrow(DiceParseError);
  });
});
