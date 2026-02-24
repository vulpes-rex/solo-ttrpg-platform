import { type Rng, defaultRng } from '../rng/rng.js';
import { rollD100 } from '../dice/notation.js';
import { Likelihood, YesNo, type OracleResult } from './types.js';

/**
 * Mythic GME Fate Chart thresholds.
 * THRESHOLDS[chaosFactor - 1][likelihoodIndex]
 * Roll d100: result <= threshold → YES
 *
 * Columns (left to right): Impossible, VeryUnlikely, Unlikely, FiftyFifty,
 *                          Likely, VeryLikely, SureThing
 */
const THRESHOLDS: readonly (readonly number[])[] = [
  [  0,  5, 15, 20, 25, 35, 45], // chaos 1
  [  0,  5, 15, 25, 35, 45, 55], // chaos 2
  [  0,  5, 20, 35, 45, 55, 65], // chaos 3
  [  0, 10, 25, 45, 55, 65, 75], // chaos 4
  [  5, 15, 35, 50, 65, 75, 85], // chaos 5
  [  5, 20, 45, 55, 75, 85, 90], // chaos 6
  [ 10, 25, 50, 65, 80, 90, 95], // chaos 7
  [ 15, 35, 55, 75, 85, 95, 97], // chaos 8
  [ 20, 45, 65, 85, 90, 98, 99], // chaos 9
] as const;

const LIKELIHOOD_INDEX: Record<Likelihood, number> = {
  [Likelihood.Impossible]:   0,
  [Likelihood.VeryUnlikely]: 1,
  [Likelihood.Unlikely]:     2,
  [Likelihood.FiftyFifty]:   3,
  [Likelihood.Likely]:       4,
  [Likelihood.VeryLikely]:   5,
  [Likelihood.SureThing]:    6,
};

/** Returns true when a d100 roll is a doubles value (11, 22, … 99, 100→treated as 00). */
function isDoubles(roll: number): boolean {
  if (roll === 100) return true; // 00 on percentile dice
  const tens = Math.floor(roll / 10);
  const ones = roll % 10;
  return tens === ones && tens !== 0;
}

/**
 * Ask the Mythic GME oracle a yes/no question.
 *
 * @param likelihood - How likely the answer is YES before chaos adjustment.
 * @param chaosFactor - Current Chaos Factor (integer 1–9).
 * @param rng - Optional seeded RNG for reproducible results.
 */
export function askOracle(
  likelihood: Likelihood,
  chaosFactor: number,
  rng: Rng = defaultRng,
): OracleResult {
  if (chaosFactor < 1 || chaosFactor > 9 || !Number.isInteger(chaosFactor)) {
    throw new RangeError(`chaosFactor must be an integer from 1 to 9, got ${chaosFactor}`);
  }

  const threshold = THRESHOLDS[chaosFactor - 1]![LIKELIHOOD_INDEX[likelihood]]!;
  const roll = rollD100(rng);
  const isYes = roll <= threshold;
  const exceptional = isDoubles(roll);
  const randomEvent = exceptional && roll <= chaosFactor * 10;

  let answer: YesNo;
  if (isYes) {
    answer = exceptional ? YesNo.ExceptionalYes : YesNo.Yes;
  } else {
    answer = exceptional ? YesNo.ExceptionalNo : YesNo.No;
  }

  return {
    roll,
    answer,
    isExceptional: exceptional,
    randomEvent,
  };
}
