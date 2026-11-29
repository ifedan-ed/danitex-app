// What each kind of science lab is called on its card, as the website's
// Virtual labs page has it (web/src/learn/VirtualLabsPage.tsx kindTitles).
// A practical's own title (practical.lab.title) comes first: several share
// a bench (three on the calorimetry one), so the bank's each carry one, and
// these name only a practical without. A kind not named here is called by
// its aim.
import type { components } from "@/api/schema";

export type LabPractical = components["schemas"]["LabPractical"];

export const kindTitles: Record<string, string> = {
  pendulum: 'The simple pendulum', ohm: 'Ohm’s law', titration: 'Acid–base titration', food_tests: 'Food tests',
  osmosis: 'Osmosis in potato strips', hooke: 'Hooke’s law', refraction: 'Refraction through a glass block',
  moments: 'The principle of moments', rates: 'Rates of reaction', salts: 'Analysis of salts', electrolysis: 'Electrolysis',
  microscope: 'The light microscope', photosynthesis: 'Photosynthesis in pondweed', enzymes: 'Amylase and temperature',
  chromatography: 'Paper chromatography', lens: 'The converging lens',
  slide_wire: 'The slide wire: metre bridge and potentiometer',
  spring_oscillation: 'Oscillations of a loaded spring',
  concave_mirror: 'The concave mirror by no parallax',
  calorimetry: 'Calorimetry',
  prism: 'The prism and the semicircular block',
  resonance_tube: 'The resonance tube: the speed of sound',
  induction: 'Electromagnetic induction: magnet, coil and transformer',
  photoelectric: 'The photoelectric effect: Planck’s constant',
  gm_counter: 'Radioactivity with a GM counter: half-life and absorption',
  graph_paper: 'A graph on graph paper',
  construction: 'Geometrical construction',
};

/** The bank's labs by subject, in the order the bank lists them, each with
 * its card title: its own, or its bench's; two untitled labs of one kind
 * and aim are told apart as sets. */
export function labsBySubject(list: readonly LabPractical[]): { subjectId: number; subject: string; labs: { lab: LabPractical; title: string }[] }[] {
  const out = new Map<number, { subjectId: number; subject: string; labs: { lab: LabPractical; title: string }[] }>();
  for (const l of list) {
    const g = out.get(l.subject_id) ?? { subjectId: l.subject_id, subject: l.subject, labs: [] };
    out.set(l.subject_id, g);
    g.labs.push({ lab: l, title: "" });
  }
  for (const g of out.values()) {
    for (const item of g.labs) {
      const same = g.labs.filter((m) => !m.lab.title && m.lab.kind === item.lab.kind && m.lab.name === item.lab.name);
      item.title = item.lab.title || (kindTitles[item.lab.kind] ?? item.lab.name) + (same.length > 1 ? `, set ${same.indexOf(item) + 1}` : "");
    }
  }
  return [...out.values()];
}
