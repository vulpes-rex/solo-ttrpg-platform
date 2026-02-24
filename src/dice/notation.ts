import { type Rng, defaultRng } from '../rng/rng.js';
import { type RollResult } from './types.js';
import { parseDiceNotation } from './parser.js';
import { evaluate } from './evaluator.js';

/** Parse and evaluate a dice notation string in one step. */
export function roll(notation: string, rng: Rng = defaultRng): RollResult {
  return evaluate(parseDiceNotation(notation), rng);
}

/** Roll a d100 and return the raw integer result (1–100). */
export function rollD100(rng: Rng = defaultRng): number {
  return rng.nextInt(1, 100);
}

/** Roll a d10 and return the raw integer result (1–10). */
export function rollD10(rng: Rng = defaultRng): number {
  return rng.nextInt(1, 10);
}
