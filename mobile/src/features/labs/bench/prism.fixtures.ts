// Copied from web/src/labs/prism.fixtures.ts; keep the two in step. Only the imports differ (and the empty graph, typed as the app types it).
import type { Practical as PublicPractical } from '@/api/prep';

// The prism and the semicircular block as a learner is handed them, cut
// down: the same benches as internal/qbank/testdata/lab_prism.json and
// lab_critical_angle.json.
const bare = { apparatus: [], procedure: [], graph: null as never, steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

export function prismTask(): PublicPractical {
  return {
    ...bare, aim: 'To find the minimum deviation of a prism.',
    lab: { kind: 'prism', intro: 'This is the drawing board.',
      prism: { shape: 'triangle', refractive_index: 1.5, triangle: { side_cm: 6, incidence_column: 0, emergence_column: 1, deviation_column: 2 } } },
    table: { columns: [{ heading: 'Angle of incidence $i$', unit: '°' }, { heading: 'Angle of emergence $e$', unit: '°' }, { heading: 'Angle of deviation $D$', unit: '°' }],
      rows: ['30', '40', '50', '60', '70'].map((i) => [i, '', '']), marks: 10 },
  };
}

export function blockTask(): PublicPractical {
  return {
    ...bare, aim: 'To measure the critical angle of glass.',
    lab: { kind: 'prism', intro: 'This is the block.',
      prism: { shape: 'semicircle', refractive_index: 1.5, semicircle: { radius_cm: 5, glass_column: 0, air_column: 1 } } },
    table: { columns: [{ heading: 'Angle in the glass $\\theta$', unit: '°' }, { heading: 'Angle in the air $e$', unit: '°' }, { heading: '$\\sin\\theta$' }, { heading: '$\\sin e$' }],
      rows: [['10', '', '', ''], ['30', '', '', ''], ['40', '', '', ''], ['', '90', '', '']], marks: 8 },
  };
}
