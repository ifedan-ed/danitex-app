// Copied from web/src/labs/photoelectric.fixtures.ts; keep the two in step. Only the imports differ (and the empty graph, typed as the app types it).
import type { Practical as PublicPractical } from '@/api/prep';

// The photoelectric bench as a learner is handed it, cut down: the same
// bench as internal/qbank/testdata/lab_photoelectric.json.
const bare = { apparatus: [], procedure: [], graph: null as never, steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

export function photoelectricTask(): PublicPractical {
  return {
    ...bare, aim: 'To find Planck’s constant from the stopping potential.',
    lab: { kind: 'photoelectric', intro: 'This is the bench.',
      photoelectric: { lambda_column: 0, f_column: 1, v_column: 2, cathode: 'caesium-antimony', work_function_ev: 2.1, zero_ua: [4, 3, 4.5, 0.8, 1.5, 0.15],
        room_ua: 0.1, pd_max_v: 1.5, voltmeter_division_v: 0.05, planck_step: 1, work_function_step: 4 } },
    table: { columns: [{ heading: 'Wavelength $\\lambda$', unit: 'nm' }, { heading: 'Frequency $f$', unit: '10¹⁴ Hz' }, { heading: 'Stopping potential $V_s$', unit: 'V' }],
      rows: ['365.0', '404.7', '435.8', '491.6', '546.1', '578.0'].map((l) => [l, '', '']), marks: 6 },
  };
}
