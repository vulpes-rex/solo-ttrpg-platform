export enum Likelihood {
  Impossible   = 'Impossible',
  VeryUnlikely = 'VeryUnlikely',
  Unlikely     = 'Unlikely',
  FiftyFifty   = 'FiftyFifty',
  Likely       = 'Likely',
  VeryLikely   = 'VeryLikely',
  SureThing    = 'SureThing',
}

export enum YesNo {
  Yes            = 'Yes',
  No             = 'No',
  ExceptionalYes = 'ExceptionalYes',
  ExceptionalNo  = 'ExceptionalNo',
}

export enum SceneOutcome {
  Proceeds    = 'Proceeds',
  Altered     = 'Altered',
  Interrupted = 'Interrupted',
}

export interface OracleResult {
  /** Raw d100 roll (1–100; 0 on the dice is treated as 100) */
  roll: number;
  answer: YesNo;
  isExceptional: boolean;
  /** True when doubles were rolled AND roll <= chaosFactor * 10 */
  randomEvent: boolean;
}

export interface SceneResult {
  /** Raw d10 roll */
  roll: number;
  outcome: SceneOutcome;
}

export interface RandomEvent {
  action: string;
  subject: string;
  actionRoll: number;
  subjectRoll: number;
}
