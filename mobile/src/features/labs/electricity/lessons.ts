// Copied from web/src/electricity/lessons.ts (the lessons of "Electricity
// from the ground up", in the order they are meant to be taken:
// docs/electricity.md); keep the two in step. Each is learn, practise, then
// a mastery check, as the computer labs are. The website's paths are
// replaced by the app's routes.

export type LessonId = 'basics' | 'series' | 'meters' | 'ohm' | 'energy' | 'safety';

export interface LessonInfo {
  id: LessonId;
  name: string;
  summary: string;
  /** The syllabus topics it serves. */
  topics: readonly string[];
  /** What "mastered" means here, said to the learner. */
  mastery: string;
}

export const lessons: readonly LessonInfo[] = [
  {
    id: 'basics', name: 'Charge, current, voltage and resistance',
    summary: 'Make a bulb light, and learn what is flowing, what pushes it and what holds it back.',
    topics: ['Electric charge and current', 'E.m.f. and potential difference', 'Resistance'],
    mastery: 'Build a working circuit with no help, right when you first ask for it to be checked, then answer six questions with none wrong.',
  },
  {
    id: 'series', name: 'Series and parallel',
    summary: 'Two bulbs, two ways to connect them. See what is shared, what is the same, and what one broken bulb does.',
    topics: ['Series and parallel arrangement', 'Resistors in series and parallel', 'House wiring'],
    mastery: 'Wire the circuit asked for with no help, right at the first check, then six questions with none wrong.',
  },
  {
    id: 'meters', name: 'Measuring current and p.d.',
    summary: 'Where an ammeter goes, where a voltmeter goes, and what happens when each is put in wrongly.',
    topics: ['Ammeter and voltmeter', 'E.m.f., terminal p.d. and internal resistance'],
    mastery: 'Connect both meters correctly at the first check, with no fuse blown, then six questions with none wrong.',
  },
  {
    id: 'ohm', name: 'Ohm’s law',
    summary: 'Take readings of p.d. and current for a resistor, find what stays the same, and meet V = IR.',
    topics: ['Ohm’s law', 'Ohmic and non-ohmic conductors'],
    mastery: 'Set up the meters to find a resistance, right at the first check, then six questions with none wrong.',
  },
  {
    id: 'energy', name: 'Energy, power and the bill',
    summary: 'Power in watts, energy in joules and kilowatt-hours, and how a month’s electricity bill in naira is worked out.',
    topics: ['Electrical energy and power', 'The kilowatt-hour', 'Cost of electricity'],
    mastery: 'Eight questions on power, energy and cost, none wrong, with no working shown.',
  },
  {
    id: 'safety', name: 'Fuses, earthing and safety',
    summary: 'Why a fuse melts, which fuse to fit, what the three wires in a plug do, and how earthing saves a life.',
    topics: ['Fuses and circuit breakers', 'The three-pin plug', 'Earthing', 'Electrical safety'],
    mastery: 'Eight questions on fuses, wiring and earthing, none wrong.',
  },
];

export const electricityRoute = "/learn/labs/electricity";
export const lessonRoute = (id: LessonId) => `${electricityRoute}/${id}`;

export function lessonOf(id: string | undefined): LessonInfo | undefined {
  return lessons.find((l) => l.id === id);
}

export function nextLesson(id: LessonId): LessonInfo | undefined {
  return lessons[lessons.findIndex((l) => l.id === id) + 1];
}
