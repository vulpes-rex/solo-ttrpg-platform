import { type Rng, defaultRng } from '../rng/rng.js';
import { type DiceExpression, type DieResult, type RollResult } from './types.js';

export function evaluate(expr: DiceExpression, rng: Rng = defaultRng): RollResult {
  // Roll all dice
  const rawValues: number[] = [];
  for (let i = 0; i < expr.count; i++) {
    rawValues.push(rng.nextInt(1, expr.sides));
  }

  let dice: DieResult[];

  if (expr.keepDrop === undefined) {
    dice = rawValues.map((value) => ({ value, kept: true }));
  } else {
    const { mode, count: kdCount } = expr.keepDrop;

    // Build indexed list for sorting
    const indexed = rawValues.map((value, idx) => ({ value, idx }));

    // Sort ascending
    const sorted = [...indexed].sort((a, b) => a.value - b.value);

    // Determine which indices are kept
    let keptIndices: Set<number>;
    if (mode === 'kh') {
      // keep highest N
      keptIndices = new Set(sorted.slice(sorted.length - kdCount).map((x) => x.idx));
    } else if (mode === 'kl') {
      // keep lowest N
      keptIndices = new Set(sorted.slice(0, kdCount).map((x) => x.idx));
    } else if (mode === 'dh') {
      // drop highest N → keep everything except the top N
      const dropped = new Set(sorted.slice(sorted.length - kdCount).map((x) => x.idx));
      keptIndices = new Set(indexed.filter((x) => !dropped.has(x.idx)).map((x) => x.idx));
    } else {
      // dl: drop lowest N → keep everything except the bottom N
      const dropped = new Set(sorted.slice(0, kdCount).map((x) => x.idx));
      keptIndices = new Set(indexed.filter((x) => !dropped.has(x.idx)).map((x) => x.idx));
    }

    dice = rawValues.map((value, idx) => ({ value, kept: keptIndices.has(idx) }));
  }

  const keptValues = dice.filter((d) => d.kept).map((d) => d.value);
  const total = keptValues.reduce((sum, v) => sum + v, 0) + expr.modifier;

  // Build normalized expression string
  const expression = buildExpressionString(expr);

  return { expression, dice, keptValues, modifier: expr.modifier, total };
}

function buildExpressionString(expr: DiceExpression): string {
  let s = `${expr.count}d${expr.sides}`;
  if (expr.keepDrop !== undefined) {
    s += `${expr.keepDrop.mode}${expr.keepDrop.count}`;
  }
  if (expr.modifier > 0) {
    s += `+${expr.modifier}`;
  } else if (expr.modifier < 0) {
    s += `${expr.modifier}`;
  }
  return s;
}
