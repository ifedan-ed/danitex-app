// Copied from web/src/labs/induction.fixtures.ts; keep the two in step. Only the imports differ (and the empty graph, typed as the app types it).
import type { Practical as PublicPractical } from '@/api/prep';

// The induction bench as a learner is handed it, cut down: the same
// benches as internal/qbank/testdata/lab_induction.json and
// lab_transformer.json.
const bare = { apparatus: [], procedure: [], graph: null as never, steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };

const actions = [
  { name: 'N pole pushed in slowly, 300-turn coil', pole: 'N', motion: 'in_slow', turns: 300, magnets: 1 },
  { name: 'N pole pushed in quickly, 300-turn coil', pole: 'N', motion: 'in_quick', turns: 300, magnets: 1 },
  { name: 'N pole held still inside, 300-turn coil', pole: 'N', motion: 'still', turns: 300, magnets: 1 },
  { name: 'N pole pulled out quickly, 300-turn coil', pole: 'N', motion: 'out_quick', turns: 300, magnets: 1 },
  { name: 'S pole pushed in quickly, 300-turn coil', pole: 'S', motion: 'in_quick', turns: 300, magnets: 1 },
  { name: 'N pole pushed in quickly, 600-turn coil', pole: 'N', motion: 'in_quick', turns: 600, magnets: 1 },
  { name: 'Two magnets, N poles together, pushed in quickly, 300-turn coil', pole: 'N', motion: 'in_quick', turns: 300, magnets: 2 },
] as const;

export function magnetCoilTask(): PublicPractical {
  return {
    ...bare, aim: 'To show Faraday’s and Lenz’s laws with a magnet and a coil.',
    lab: { kind: 'induction', intro: 'This is the bench.',
      induction: { mode: 'magnet_coil', magnet_coil: {
        coils: [{ turns: 300, ohms: 5 }, { turns: 600, ohms: 10 }], coil_radius_cm: 2, coil_length_cm: 8, magnet_moment: 0.2, magnet_length_cm: 6,
        travel_cm: 13, slow_cm_s: 5, quick_cm_s: 40, galvanometer_ohms: 40, microamps_per_division: 10, divisions: 30, period_s: 0.4, damping: 0.6,
        zero_error_div: 1.5, test_emf: 1.5, test_ohms: 100000, action_column: 0, direction_column: 1, size_column: 2, face_column: 3,
        actions: actions.map(({ pole, motion, turns, magnets }) => ({ pole, motion, turns, magnets })),
      } } },
    table: { columns: [{ heading: 'Action', kind: 'text' }, { heading: 'Deflection', kind: 'text' }, { heading: 'Largest deflection', unit: 'divisions' }, { heading: 'Face nearest the magnet', kind: 'text' }],
      rows: actions.map((a) => [a.name, '', '', '']), marks: 8 },
  };
}

export function transformerTask(): PublicPractical {
  return {
    ...bare, aim: 'To find the turns ratio and efficiency of a transformer.',
    lab: { kind: 'induction', intro: 'This is the bench.',
      induction: { mode: 'transformer', transformer: {
        primary_turns: 300, primary_ohms: 0.2, leakage_ohms: 0.95, magnetising_ohms: 25, core_loss_ohms: 150, loose_leakage_ohms: 2, loose_magnetising_ohms: 6,
        secondaries: [75, 150, 300, 600, 900].map((turns) => ({ turns, ohms: Math.round((0.2 * turns / 300) * 1000) / 1000 })),
        load_ohms: 2, supply_ohms: 0.6, supply_max_volts: 12, trip_amps: 1.5, primary_volts: 4,
        primary_voltmeter: { max: 5, division: 0.1 }, secondary_voltmeter: { max: 12, division: 0.2 }, ammeter: { max: 1, division: 0.02 },
        turns_column: 0, load_column: 1, vp_column: 2, vs_column: 3, ip_column: 4, is_column: 5,
      } } },
    table: { columns: [{ heading: 'Secondary turns $N_s$' }, { heading: 'Load', unit: 'Ω', kind: 'text' }, { heading: '$V_p$', unit: 'V' }, { heading: '$V_s$', unit: 'V' },
      { heading: '$I_p$', unit: 'A' }, { heading: '$I_s$', unit: 'A' }, { heading: '$V_s/V_p$' }],
      rows: [...['75', '150', '300', '600', '900'].map((n) => [n, 'none', '', '', '', '0', '']), ['150', '2.0', '', '', '', '', '']], marks: 6 },
  };
}
