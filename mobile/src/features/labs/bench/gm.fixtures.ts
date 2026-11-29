// Copied from web/src/labs/gm.fixtures.ts; keep the two in step. Only the imports differ (and the empty graph, typed as the app types it).
import type { Practical as PublicPractical } from '@/api/prep';

// The GM counter as a learner is handed it, cut down: the same benches and
// the same stored counts as internal/qbank/testdata/lab_half_life.json and
// lab_beta_absorption.json.
const bare = { apparatus: [], procedure: [], graph: null as never, steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };
const columns = (x: { heading: string; unit: string }, count: string) => [x, { heading: count }, { heading: 'Corrected count $C$' }, { heading: '$\\ln C$' }];

export function halfLifeTask(): PublicPractical {
  return {
    ...bare, aim: 'To find the half-life of protactinium-234.',
    lab: { kind: 'gm_counter', intro: 'This is the bench.',
      gm_counter: { mode: 'half_life', x_column: 0, count_column: 1, corrected_column: 2, ln_column: 3, count_s: 10, distance_cm: 2, hidden_cm: 1, start_cm: 5,
        background_per_min: 30, rate_per_s: 42, half_life_s: 70,
        readings: [{ step: 0, boxed: true, seconds: 300, count: 139 },
          ...[403, 282, 196, 122, 75, 54, 47].map((count, row) => ({ row, start_s: row * 40, seconds: 10, count }))] } },
    table: { columns: columns({ heading: 'Time $t$', unit: 's' }, 'Count in 10 s'), rows: ['0', '40', '80', '120', '160', '200', '240'].map((t) => [t, '', '', '']), marks: 10 },
  };
}

export function absorptionTask(): PublicPractical {
  return {
    ...bare, aim: 'To find how aluminium absorbs beta particles.',
    lab: { kind: 'gm_counter', intro: 'This is the bench.',
      gm_counter: { mode: 'absorption', x_column: 0, count_column: 1, corrected_column: 2, ln_column: 3, count_s: 60, distance_cm: 3, hidden_cm: 1, start_cm: 6,
        background_per_min: 25, rate_per_s: 20, mu_al_per_mm: 1.15, mu_paper_per_mm: 0.35, mu_lead_per_mm: 5,
        absorbers: [{ name: 'Paper', material: 'paper', mm: 0.1 }, { name: 'Aluminium 0.5 mm', material: 'aluminium', mm: 0.5 },
          { name: 'Aluminium 1.0 mm', material: 'aluminium', mm: 1 }, { name: 'Aluminium 2.0 mm', material: 'aluminium', mm: 2 },
          { name: 'Aluminium 5.0 mm', material: 'aluminium', mm: 5 }, { name: 'Lead 10 mm', material: 'lead', mm: 10 }],
        readings: [{ step: 0, boxed: true, seconds: 300, count: 140 },
          ...[1212, 708, 423, 228, 138, 84].map((count, row) => ({ row, al_mm: row * 0.5, seconds: 60, count })),
          { step: 5, paper_mm: 0.1, seconds: 60, count: 1137 }, { step: 6, al_mm: 5, seconds: 60, count: 28 }, { step: 7, lead_mm: 10, seconds: 60, count: 27 }] } },
    table: { columns: columns({ heading: 'Thickness of aluminium $x$', unit: 'mm' }, 'Count in 60 s'), rows: ['0.0', '0.5', '1.0', '1.5', '2.0', '2.5'].map((x) => [x, '', '', '']), marks: 9 },
  };
}
