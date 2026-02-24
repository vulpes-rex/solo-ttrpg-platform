import { type Rng, defaultRng } from '../rng/rng.js';
import { rollD10 } from '../dice/notation.js';
import { SceneOutcome, type SceneResult } from './types.js';

/**
 * Perform a Mythic GME Scene Check.
 *
 * Roll d10 vs the current Chaos Factor:
 *   - roll > chaos  → scene Proceeds as expected
 *   - roll === chaos → scene is Altered (twist, but scene still happens)
 *   - roll < chaos  → scene is Interrupted by a Random Event
 *
 * @param chaosFactor - Current Chaos Factor (integer 1–9).
 * @param rng - Optional seeded RNG.
 */
export function checkScene(chaosFactor: number, rng: Rng = defaultRng): SceneResult {
  if (chaosFactor < 1 || chaosFactor > 9 || !Number.isInteger(chaosFactor)) {
    throw new RangeError(`chaosFactor must be an integer from 1 to 9, got ${chaosFactor}`);
  }

  const roll = rollD10(rng);
  let outcome: SceneOutcome;

  if (roll > chaosFactor) {
    outcome = SceneOutcome.Proceeds;
  } else if (roll === chaosFactor) {
    outcome = SceneOutcome.Altered;
  } else {
    outcome = SceneOutcome.Interrupted;
  }

  return { roll, outcome };
}
