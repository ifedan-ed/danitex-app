// Copied from web/src/labs/guide.ts (the guide's shape and rules, no drawing);
// keep the two in step. Only the import of the practical's type differs.
import type { Practical as PublicPractical } from '@/api/prep';

// A lab's guide (docs/labs-and-atlas.md#the-guide): the practical's own
// words, cut to be shown a piece at a time while the bench is worked. The
// procedure is steps of one action each, which the bench ticks off; the
// theory is cards of one idea each; the words a learner may not know can
// be pressed for their meaning; and what happens at the bench is met with
// a "what you see / why" note. The guide is written in the bank with the
// practical (internal/qbank/practical_lab_guide.go) and arrives on its lab.
//
// This file is the guide's shape and its rules, with no drawing in it.

export type LabGuide = NonNullable<NonNullable<PublicPractical['lab']>['guide']>;
export type GuideStep = NonNullable<LabGuide['steps']>[number];
export type GuideCard = NonNullable<LabGuide['cards']>[number];
export type GuideTerm = NonNullable<LabGuide['terms']>[number];
export type GuideNote = NonNullable<LabGuide['notes']>[number];

// Something the learner did at the bench, or that happened there, by the
// name its bench gives it ("release", "record", "end").
export type BenchEvent = string;

// What a bench is handed when its lab has a guide: the part the step in
// hand is about, to point out, and where to say what happens on it.
export interface Guided {
  focus?: string;
  onEvent?: (event: BenchEvent) => void;
}

// What each kind of bench says as it is worked, and the parts it can point
// out: the same lists as the bank's (labEvents and labParts in
// practical_lab_guide.go), which refuses a guide that names anything else.
// guide.test.ts holds every guide in the bank's test data to these.
export const benchEvents: Record<string, readonly string[]> = {
  pendulum: ['length', 'release', 'started', 'timed', 'record', 'complete'],
  ohm: ['key_closed', 'current_set', 'key_opened', 'record', 'complete'],
  titration: ['fill', 'pipette', 'indicator', 'near', 'end', 'past', 'initial', 'final'],
  food_tests: ['reagent', 'heated', 'positive_iodine', 'positive_benedict', 'positive_biuret', 'positive_sudan', 'negative', 'record', 'complete'],
  osmosis: ['weigh_before', 'record_before', 'immerse', 'all_immersed', 'wait', 'take_out', 'blot', 'weigh_after', 'record_after', 'complete'],
  hooke: ['load', 'level', 'record', 'beyond_limit', 'unloaded', 'permanent', 'complete'],
  refraction: ['angle', 'p3', 'p4', 'lifted', 'record', 'complete'],
  moments: ['load', 'unknown', 'balanced', 'record', 'complete'],
  rates: ['measure', 'warmed', 'acid', 'gone', 'timed', 'record', 'complete'],
  salts: ['reagent', 'precipitate', 'dissolved', 'gas', 'ammonia', 'milky', 'ring', 'flame', 'record', 'complete'],
  electrolysis: ['key_closed', 'current_set', 'started', 'key_opened', 'let_out', 'pop', 'relight', 'put_in', 'take_out', 'rinse', 'dry', 'weigh', 'carbon', 'record', 'complete'],
  microscope: ['lamp', 'close', 'sharp', 'objective', 'micrometer', 'onion', 'cracked', 'record', 'complete'],
  photosynthesis: ['dark', 'shield', 'lamp', 'moved', 'started', 'minute', 'extra', 'record', 'complete'],
  enzymes: ['bath', 'at_temperature', 'mix', 'spot', 'blue_black', 'purple', 'starch_gone', 'control', 'record', 'complete'],
  chromatography: ['line', 'felt', 'spot', 'blot', 'uncovered', 'stand', 'drowned', 'ink', 'separating', 'near_top', 'top', 'out', 'mark', 'lost', 'dry',
    'front', 'record', 'complete'],
  lens: ['place', 'sharp', 'past', 'record', 'complete'],
  slide_wire: ['key_closed', 'key_opened', 'connect', 'box', 'across', 'ends', 'same_way', 'slam', 'rough', 'protect_off', 'balance', 'drag', 'record', 'complete'],
  spring_oscillation: ['load', 'pin', 'pull', 'release', 'started', 'timed', 'record', 'complete', 'off_hook', 'overstretched'],
  concave_mirror: ['place', 'sway', 'lost', 'apart', 'together', 'past', 'record', 'complete'],
  calorimetry: ['trial', 'balance', 'pour', 'jacket', 'lid', 'stir', 'steady', 'lift', 'block_in', 'slow', 'highest', 'dry', 'ice_in', 'wet_ice', 'melted', 'lowest', 'oil', 'lag', 'switch_on', 'switch_off', 'started', 'record', 'complete'],
  prism: ['angle', 'p3', 'p4', 'lifted', 'aimed', 'graze', 'total', 'record', 'complete'],
  resonance_tube: ['fork', 'short', 'strike', 'faint', 'past', 'loudest', 'second', 'record', 'complete'],
  induction: ['zero', 'tested', 'row', 'push', 'pull', 'still', 'peak', 'late', 'coil', 'clamp', 'supply_on', 'supply_off', 'vp_set', 'load_on', 'load_off', 'tripped', 'record', 'complete'],
  photoelectric: ['lid', 'dark', 'filter', 'flows', 'sensitive', 'overload', 'coarse_zero', 'cutoff', 'beyond', 'stray', 'iris', 'record', 'complete'],
  gm_counter: ['boxed', 'out', 'placed', 'moved', 'shake', 'separated', 'started', 'absorber', 'paper', 'lead', 'count', 'counted', 'early', 'short', 'late', 'background', 'record', 'complete'],
  construction: ['line', 'ruler', 'radius', 'arc', 'circle', 'point', 'crossing', 'label', 'protractor'],
};

export const benchParts: Record<string, readonly string[]> = {
  pendulum: ['length', 'bob', 'watch', 'record'],
  ohm: ['current', 'key', 'rheostat', 'reading'],
  titration: ['setup', 'tap', 'reading'],
  food_tests: ['sample', 'test', 'reagents', 'conclude'],
  osmosis: ['strip', 'handle', 'time', 'balance'],
  hooke: ['masses', 'eye', 'reading'],
  refraction: ['angle', 'p3', 'p4', 'draw', 'reading'],
  moments: ['load', 'knife', 'reading'],
  rates: ['mixture', 'flask', 'watch', 'record'],
  salts: ['sample', 'test', 'reagents', 'conclude'],
  electrolysis: ['circuit', 'watch', 'tubes', 'plates', 'reading'],
  microscope: ['light', 'knobs', 'reading'],
  photosynthesis: ['setup', 'lamp', 'watch', 'tally', 'record'],
  enzymes: ['bath', 'tubes', 'watch', 'reading'],
  chromatography: ['line', 'spots', 'tank', 'watch', 'front', 'rule'],
  slide_wire: ['key', 'cell', 'box', 'jockey', 'galvanometer', 'protective', 'rule', 'reading'],
  concave_mirror: ['object', 'eye', 'pin', 'rule', 'reading'],
  lens: ['lens', 'screen', 'rule', 'reading'],
  spring_oscillation: ['masses', 'pin', 'hanger', 'watch', 'record'],
  calorimetry: ['trial', 'balance', 'calorimeter', 'stirrer', 'block', 'ice', 'thermometer', 'reading', 'circuit', 'watch'],
  prism: ['angle', 'p3', 'p4', 'draw', 'reading', 'aim', 'turn'],
  resonance_tube: ['forks', 'strike', 'tube', 'meter', 'rule', 'thermometer', 'reading'],
  induction: ['zero', 'test', 'row', 'magnet', 'coil', 'galvanometer', 'freeze', 'reading', 'yoke', 'supply', 'meters', 'load'],
  photoelectric: ['lid', 'shutter', 'filters', 'iris', 'potentiometer', 'voltmeter', 'microammeter', 'range', 'reading'],
  gm_counter: ['box', 'source', 'bottle', 'tube', 'rule', 'absorbers', 'scaler', 'gate', 'watch', 'record'],
  construction: ['sheet', 'pencil', 'ruler', 'compasses', 'point', 'protractor', 'names', 'lens'],
};

// Whether a part of the bench is the one the step in hand is about: the
// value of its data-pointed attribute (guide.css draws the ring).
export const pointed = (focus: string | undefined, ...parts: string[]): true | undefined =>
  (focus !== undefined && parts.includes(focus)) || undefined;

// Where the learner is in the guide: the step in hand, and how many times
// the bench has already said that step's event (`got`), for a step that
// needs it more than once (`times`: "name C, A and B" is three labels).
export interface Place { at: number; got: number }

// How many times a step's event must come before the step is done.
export const timesFor = (step: GuideStep | undefined): number => Math.max(1, step?.times ?? 1);

// Where the learner is after `event`, having been at `place`. The bench
// shows how far she has got: an event that completes the step in hand
// moves her on, and so does one that completes the step after it, so a
// learner who releases the bob without first pressing a length is not left
// behind on step 1. A step with `times` is completed only by that many of
// its event: one label of three counts, and the coach stays. The step after
// is caught up with on its event in the same way, counting the event as its
// first. It looks no further ahead than that: an event that belongs to a
// later part of the practical (a reading recorded while she repeats, the
// eye levelled again) leaves her where she is. And a step that is a reading
// to record is never passed over: the coach stays on it until it is
// recorded, or she moves on by hand.
export function stepAfter(steps: readonly GuideStep[], place: Place, event: BenchEvent): Place {
  const { at, got } = place;
  const now = steps[at];
  if (!now) return place;
  if (now.done === event) return got + 1 >= timesFor(now) ? { at: at + 1, got: 0 } : { at, got: got + 1 };
  if (now.done !== undefined && isReading(now.done)) return place;
  const next = steps[at + 1];
  if (next?.done !== event) return place;
  return timesFor(next) > 1 ? { at: at + 1, got: 1 } : { at: at + 2, got: 0 };
}

// The events that are a reading written into the table.
const isReading = (event: BenchEvent): boolean => event.startsWith('record') || event === 'initial' || event === 'final';

export type Piece = { text: string } | { term: GuideTerm; shown: string };

// `text` cut at each of the guide's terms, so that a term can be drawn as
// something to press. A term is matched as a whole word in either case,
// with its plural ("oscillations"), the longest term first ("rough
// titration" before "titration"), and never inside maths ($…$).
export function pieces(text: string, terms: readonly GuideTerm[]): Piece[] {
  if (terms.length === 0) return [{ text }];
  const byLength = [...terms].sort((a, b) => b.term.length - a.term.length);
  const escaped = byLength.map((t) => t.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const find = new RegExp(`\\$[^$]*\\$|(?<![\\p{L}\\p{N}])(${escaped.join('|')})(?:es|s)?(?![\\p{L}\\p{N}])`, 'giu');
  const out: Piece[] = [];
  let from = 0;
  for (const m of text.matchAll(find)) {
    const word = m[1];
    if (word === undefined) continue; // maths: left in the text around it
    const term = byLength.find((t) => t.term.toLowerCase() === word.toLowerCase());
    if (!term) continue;
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ term, shown: m[0] });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}
