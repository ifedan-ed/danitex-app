// Copied from web/src/labs/calorimetry.fixtures.ts; keep the two in step. Only the imports differ (and the empty graph, typed as the app types it).
import type { Practical as PublicPractical } from '@/api/prep';

// The calorimetry bench as a learner is handed it, cut down: the same
// benches as internal/qbank/testdata/lab_calorimetry_*.json.
const bare = { apparatus: [], procedure: [], graph: null as never, steps: [], asks_precautions: false, auto_marks: 0, hand_marks: 0 };
const common = { room_c: 28, water_c: 4200, copper_c: 390 };

export function calorimetryTask(mode: 'mixtures' | 'ice' | 'electrical'): PublicPractical {
  if (mode === 'mixtures') {
    return {
      ...bare, aim: 'To measure the specific heat capacity of copper by the method of mixtures.',
      lab: { kind: 'calorimetry', intro: 'This is the bench.',
        calorimetry: { ...common, mode, mixtures: { calorimeter_g: 50, block_g: 200, boil_c: 100, water_column: 0, theta1_column: 1, theta2_column: 2 } } },
      table: { columns: [{ heading: 'Mass of water $m_w$', unit: 'g' }, { heading: '$\\theta_1$', unit: '°C' }, { heading: '$\\theta_2$', unit: '°C' },
        { heading: 'Heat gained', unit: 'J' }, { heading: '$c$ of copper', unit: 'J kg⁻¹ K⁻¹' }],
      rows: ['80.0', '100.0', '120.0'].map((w) => [w, '', '', '', '']), marks: 6 },
    };
  }
  if (mode === 'ice') {
    return {
      ...bare, aim: 'To determine the specific latent heat of fusion of ice by the method of mixtures.',
      lab: { kind: 'calorimetry', intro: 'This is the bench.',
        calorimetry: { ...common, mode, ice: { calorimeter_g: 62.4, water_g: 100.4, warm_c: 38, pieces_g: [5.2, 5.6, 5.4, 5.6], wet_g: 0.6, latent_j_per_kg: 334000,
          value_column: 1, empty_row: 0, water_row: 1, final_row: 2, theta1_row: 3, theta2_row: 4 } } },
      table: { columns: [{ heading: 'Quantity' }, { heading: 'Value' }],
        rows: ['Mass of calorimeter and stirrer / g', 'Mass of calorimeter, stirrer and water / g', 'Mass of calorimeter, stirrer, water and melted ice / g',
          'Initial temperature of water θ₁ / °C', 'Lowest temperature θ₂ / °C', 'Mass of water m_w / g', 'Mass of ice m_i / g'].map((q) => [q, '']), marks: 4 },
    };
  }
  return {
    ...bare, aim: 'To determine the specific heat capacity of aluminium by an electrical method.',
    lab: { kind: 'calorimetry', intro: 'This is the bench.',
      calorimetry: { ...common, room_c: 27, mode, electrical: { block_g: 1000, block_c: 900, volts: 12, amps: 4, time_column: 0, theta_column: 1 } } },
    table: { columns: [{ heading: 'Time $t$', unit: 'min' }, { heading: 'Temperature $\\theta$', unit: '°C' }, { heading: 'Temperature rise', unit: 'K' }],
      rows: Array.from({ length: 11 }, (_, m) => [String(m), '', '']), marks: 4 },
  };
}
