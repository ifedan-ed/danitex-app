// Copied from web/src/labs/resonance.fixtures.ts; keep the two in step. Only the imports differ (and the empty graph, typed as the app types it).
import type { Practical as PublicPractical } from '@/api/prep';

// The resonance tube as a learner is handed it, cut down: the same bench
// as internal/qbank/testdata/lab_resonance_tube.json.
const bare = { apparatus: [], procedure: [], graph: null as never, steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

export function resonanceTask(): PublicPractical {
  return {
    ...bare, aim: 'To measure the speed of sound in air with a resonance tube.',
    lab: { kind: 'resonance_tube', intro: 'This is the bench.',
      resonance_tube: { f_column: 0, l_column: 1, room_c: 28, diameter_cm: 3, tube_cm: 70, water_mark_cm: 12.4, rim_cm: 2, q: 30, fade_s: 8,
        temperature_step: 0, second_hz: 512, second_step: 5 } },
    table: { columns: [{ heading: 'Frequency $f$', unit: 'Hz' }, { heading: 'Length of air column $l$', unit: 'cm' }, { heading: '$1/f$', unit: '10⁻³ s' }],
      rows: ['256', '288', '320', '384', '426.7', '512'].map((f) => [f, '', '']), marks: 6 },
  };
}
