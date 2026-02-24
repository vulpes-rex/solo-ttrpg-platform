import { type Rng, defaultRng } from '../rng/rng.js';
import { rollD100 } from '../dice/notation.js';
import { type RandomEvent } from './types.js';

/**
 * Mythic GME Action Meaning Table (100 entries).
 * Original word list from "Mythic Game Master Emulator" by Tom Pigeon (Word Mill Games).
 */
export const ACTION_TABLE: readonly string[] = [
  'Abandon',    'Abduct',     'Accompany',  'Activate',   'Adapt',
  'Add',        'Advise',     'Agree',      'Allow',      'Antagonize',
  'Arrive',     'Ask',        'Attack',     'Attain',     'Attract',
  'Begin',      'Bestow',     'Block',      'Break',      'Build',
  'Burn',       'Capture',    'Change',     'Chase',      'Communicate',
  'Compete',    'Conceal',    'Control',    'Create',     'Deceive',
  'Defend',     'Delay',      'Demand',     'Deny',       'Depart',
  'Destroy',    'Detect',     'Develop',    'Disguise',   'Disrupt',
  'Divide',     'Dominate',   'Encourage',  'Escape',     'Examine',
  'Exchange',   'Expose',     'Fail',       'Fight',      'Follow',
  'Forsake',    'Gather',     'Guard',      'Guide',      'Harm',
  'Heal',       'Hinder',     'Identify',   'Ignore',     'Imitate',
  'Impact',     'Imprison',   'Increase',   'Inform',     'Inquire',
  'Inspect',    'Interrupt',  'Introduce',  'Invade',     'Involve',
  'Journey',    'Kill',       'Leave',      'Lie',        'Locate',
  'Lose',       'Manipulate', 'Move',       'Negotiate',  'Obtain',
  'Oppose',     'Oppress',    'Overindulge','Overthrow',  'Persecute',
  'Preserve',   'Pursue',     'Reduce',     'Release',    'Remove',
  'Represent',  'Rescue',     'Return',     'Reveal',     'Ruin',
  'Separate',   'Spy',        'Stop',       'Take',       'Transform',
] as const;

/**
 * Mythic GME Subject Meaning Table (100 entries).
 * Original word list from "Mythic Game Master Emulator" by Tom Pigeon (Word Mill Games).
 */
export const SUBJECT_TABLE: readonly string[] = [
  'A burden',         'A goal',           'A lie',            'A message',
  'A path',           'A plan',           'A routine',        'A secret',
  'Adversities',      'Agreement',        'Ambitions',        'Animals',
  'Balance',          'Beauty',           'A body',           'Business',
  'Chaos',            'Civilian life',    'Clothing',         'A community',
  'Competition',      'Conflict',         'Creatures',        'A crowd',
  'Current story',    'Death',            'Disputes',         'Dreams',
  'The economy',      'Emotions',         'Energy',           'The environment',
  'Equipment',        'Evil',             'A faction',        'Fame',
  'Fear',             'Food',             'The future',       'Good',
  'Happiness',        'Hard times',       'Health',           'A hero',
  'History',          'Hope',             'Illusions',        'Information',
  'Intelligence',     'Jealousy',         'Knowledge',        'The law',
  'Leadership',       'Liberty',          'A love',           'Magic',
  'Military',         'Money',            'Morals',           'A mundane element',
  'Nature',           'Needs',            'News',             'Nobility',
  'Obscure information','Opposition',     'Ornamentation',    'Outside information',
  'Pain',             'The past',         'Peace',            'People',
  'Pleasure',         'Politics',         'Power',            'Prison',
  'A prison',         'Property',         'Randomness',       'Rebels',
  'Religion',         'Riches',           'A rumor',          'Sadness',
  'Safety',           'Science',          'A side effect',    'Simple life',
  'Something mundane','Spirits',          'Strength',         'Success',
  'Suffering',        'Tension',          'A threat',         'Tools',
  'Travel',           'Truth',            'Vengeance',        'Violence',
] as const;

/**
 * Generate a Mythic GME Random Event by rolling on the action and subject tables.
 *
 * @param rng - Optional seeded RNG.
 */
export function generateRandomEvent(rng: Rng = defaultRng): RandomEvent {
  const actionRoll = rollD100(rng);
  const subjectRoll = rollD100(rng);

  const action = ACTION_TABLE[actionRoll - 1] ?? ACTION_TABLE[0]!;
  const subject = SUBJECT_TABLE[subjectRoll - 1] ?? SUBJECT_TABLE[0]!;

  return { action, subject, actionRoll, subjectRoll };
}
