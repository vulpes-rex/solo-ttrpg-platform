import { type DiceExpression, type KeepDropMode, DiceParseError } from './types.js';

// Matches: [count]d<sides>[kh|kl|dh|dl<n>][+/-<mod>]
// Examples: d20, 1d20, 2d6+3, 4d6kh3, 3d6dl1, d100-2
const DICE_REGEX =
  /^(\d+)?d(\d+)(?:(kh|kl|dh|dl)(\d+))?(?:([+-])(\d+))?$/i;

export function parseDiceNotation(notation: string): DiceExpression {
  const trimmed = notation.trim().toLowerCase();
  const match = DICE_REGEX.exec(trimmed);
  if (match === null) {
    throw new DiceParseError(notation);
  }

  const [, rawCount, rawSides, rawKdMode, rawKdCount, modSign, rawMod] = match;

  const count = rawCount !== undefined ? parseInt(rawCount, 10) : 1;
  const sides = parseInt(rawSides!, 10);

  if (count < 1 || sides < 1) {
    throw new DiceParseError(notation);
  }

  let modifier = 0;
  if (rawMod !== undefined && modSign !== undefined) {
    modifier = parseInt(rawMod, 10) * (modSign === '-' ? -1 : 1);
  }

  let keepDrop: DiceExpression['keepDrop'];
  if (rawKdMode !== undefined && rawKdCount !== undefined) {
    const kdCount = parseInt(rawKdCount, 10);
    if (kdCount < 1 || kdCount >= count) {
      throw new DiceParseError(notation);
    }
    keepDrop = { mode: rawKdMode as KeepDropMode, count: kdCount };
  }

  return {
    count,
    sides,
    modifier,
    ...(keepDrop !== undefined ? { keepDrop } : {}),
    raw: notation,
  };
}
