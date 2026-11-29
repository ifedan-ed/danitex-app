// Copied from web/src/photosynthesis (same file name); keep the two in step.
// Light and the leaf's pigments (docs/photosynthesis.md, "Why leaves are
// green"): how strongly each pigment absorbs light of each wavelength, the
// action spectrum (how fast photosynthesis goes in light of that colour),
// and the colour of each wavelength to draw it in.
//
// Each pigment's absorption is drawn as a sum of bell curves placed on its
// measured peaks in solution: chlorophyll a at 430 and 662 nm, chlorophyll
// b at 453 and 642 nm, and the carotenoids' three bands at about 425, 450
// and 478 nm with nothing beyond 520 nm. The heights are relative, as
// textbooks print them; nothing here claims a molar absorbance.

export type Pigment = 'chlA' | 'chlB' | 'carotenoid';
export const pigments: readonly Pigment[] = ['chlA', 'chlB', 'carotenoid'];
export const pigmentName: Record<Pigment, string> = { chlA: 'Chlorophyll a', chlB: 'Chlorophyll b', carotenoid: 'Carotenoids' };

// The visible light that drives photosynthesis.
export const shortest = 400;
export const longest = 700;

const bell = (nm: number, at: number, width: number) => Math.exp(-(((nm - at) / width) ** 2) / 2);

// Each pigment's bands: [peak in nm, width in nm, height].
const bands: Record<Pigment, readonly (readonly [number, number, number])[]> = {
  chlA: [[430, 13, 1], [410, 14, 0.35], [662, 10, 0.95], [615, 14, 0.12], [580, 14, 0.05], [550, 45, 0.04]],
  chlB: [[453, 12, 1], [430, 14, 0.3], [642, 10, 0.36], [595, 14, 0.06]],
  carotenoid: [[425, 11, 0.62], [450, 12, 1], [478, 12, 0.86]],
};

// A pigment's absorption at a wavelength, relative to its own peak.
export function absorbance(p: Pigment, nm: number): number {
  return bands[p].reduce((sum, [at, width, height]) => sum + height * bell(nm, at, width), 0);
}

// How much of each pigment a leaf holds, relative to chlorophyll a: about
// three of a to one of b, with less carotenoid.
const amount: Record<Pigment, number> = { chlA: 1, chlB: 0.36, carotenoid: 0.32 };
// How much of the light each pigment absorbs is passed on to drive
// photosynthesis: almost all of chlorophyll's, less of the carotenoids'.
const passedOn: Record<Pigment, number> = { chlA: 1, chlB: 0.95, carotenoid: 0.45 };

const leafRaw = (nm: number) => pigments.reduce((s, p) => s + amount[p] * absorbance(p, nm), 0);
const actionRaw = (nm: number) => pigments.reduce((s, p) => s + amount[p] * passedOn[p] * absorbance(p, nm), 0);
// Both are scaled to 1 at their highest within the visible range.
const highest = (f: (nm: number) => number) => {
  let m = 0;
  for (let nm = shortest; nm <= longest; nm += 1) m = Math.max(m, f(nm));
  return m;
};
const leafPeak = highest(leafRaw);
const actionPeak = highest(actionRaw);

// All the leaf's pigments together, as an extract in a tube absorbs: 0 to 1.
export const leafAbsorbance = (nm: number): number => leafRaw(nm) / leafPeak;
// The action spectrum: the rate of photosynthesis in light of this
// wavelength (the same energy at each), 0 to 1. It follows the absorption
// closely, which is the evidence that these pigments absorb the light used.
export const action = (nm: number): number => actionRaw(nm) / actionPeak;

// The everyday colours, each with the wavelength used for it.
export const colours = [
  { id: 'violet', name: 'Violet', nm: 415 },
  { id: 'blue', name: 'Blue', nm: 450 },
  { id: 'cyan', name: 'Blue-green', nm: 490 },
  { id: 'green', name: 'Green', nm: 530 },
  { id: 'yellow', name: 'Yellow', nm: 580 },
  { id: 'orange', name: 'Orange', nm: 610 },
  { id: 'red', name: 'Red', nm: 665 },
] as const;
export type ColourId = (typeof colours)[number]['id'];

// The name of the colour of a wavelength, by the usual bands.
export function colourName(nm: number): string {
  if (nm < 440) return 'Violet';
  if (nm < 485) return 'Blue';
  if (nm < 500) return 'Blue-green';
  if (nm < 565) return 'Green';
  if (nm < 590) return 'Yellow';
  if (nm < 625) return 'Orange';
  return 'Red';
}

// The colour of light of a wavelength on a screen, as #rrggbb: the usual
// piecewise approximation of the spectrum (after Dan Bruton), dimmed
// towards the two ends where the eye sees less.
export function wavelengthColour(nm: number): string {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm < 440) { r = (440 - nm) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = (510 - nm) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = (645 - nm) / 65; }
  else { r = 1; }
  const edge = nm < 420 ? 0.4 + (0.6 * (nm - 380)) / 40 : nm > 680 ? 0.4 + (0.6 * (700 - nm)) / 20 : 1;
  const k = Math.max(0.3, Math.min(1, edge));
  const hex = (v: number) => Math.round(255 * Math.max(0, Math.min(1, v * k)) ** 0.8).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

// The wavelengths at which a curve has its peaks, for marking them.
export function peaks(f: (nm: number) => number, from = shortest, to = longest): number[] {
  const out: number[] = [];
  for (let nm = from + 1; nm < to; nm++) {
    if (f(nm) > f(nm - 1) && f(nm) >= f(nm + 1) && f(nm) > 0.15) out.push(nm);
  }
  return out;
}

// What the learner is told about light of one wavelength falling on a leaf.
export function verdict(nm: number): string {
  const a = leafAbsorbance(nm);
  const name = colourName(nm).toLowerCase();
  if (a > 0.45) return `Chlorophyll absorbs ${name} light strongly, so this colour drives photosynthesis fast.`;
  if (a > 0.2) return `Some ${name} light is absorbed; photosynthesis goes at a moderate rate.`;
  return `Chlorophyll absorbs very little ${name} light: most is reflected or passes through the leaf, and photosynthesis is slow.`;
}
