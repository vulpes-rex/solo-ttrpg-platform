export type KeepDropMode = 'kh' | 'kl' | 'dh' | 'dl';

export interface KeepDropModifier {
  mode: KeepDropMode;
  count: number;
}

export interface DiceExpression {
  count: number;
  sides: number;
  modifier: number;
  keepDrop?: KeepDropModifier;
  raw: string;
}

export interface DieResult {
  value: number;
  /** false when this die was dropped by a keep/drop rule */
  kept: boolean;
}

export interface RollResult {
  /** Normalized expression string, e.g. "4d6kh3+2" */
  expression: string;
  /** One entry per die rolled */
  dice: DieResult[];
  /** Values of kept dice only */
  keptValues: number[];
  modifier: number;
  /** sum(keptValues) + modifier */
  total: number;
}

export class DiceParseError extends Error {
  constructor(notation: string) {
    super(`Invalid dice notation: "${notation}"`);
    this.name = 'DiceParseError';
  }
}
