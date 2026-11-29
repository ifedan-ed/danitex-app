// Copied from web/src/labs (same file name); keep the two in step.
// A ruled scale seen close up (docs/labs-and-atlas.md): the part of a
// rule, a protractor or a thermometer around the thing being read, drawn
// so that the learner reads it as on the bench. Apart from React, so the
// arithmetic can be tested.

export interface Tick { value: number; kind: 'small' | 'mid' | 'numbered'; text: string }

// How many decimal places a scale's numbers and marks are said with.
export const placesOf = (step: number): number => Math.max(0, -Math.floor(Math.log10(step) + 1e-9));

// The marks of a scale between lo and hi: one every `division`, every
// fifth longer, and every `numbered`th (10 unless said) with its number.
export function ticksBetween(lo: number, hi: number, division: number, numbered = 10): Tick[] {
  const out: Tick[] = [];
  const places = placesOf(division * numbered);
  for (let k = Math.ceil(lo / division - 1e-9); k * division <= hi + 1e-9; k += 1) {
    const kind = k % numbered === 0 ? 'numbered' : k % 5 === 0 ? 'mid' : 'small';
    out.push({ value: k * division, kind, text: kind === 'numbered' ? (k * division).toFixed(places) : '' });
  }
  return out;
}

// Where a value sits among the marks, in words, as a sighted learner sees
// it and no closer: "on the 14.3 mark", "between the 14.3 and 14.4 marks".
export function among(value: number, division: number): string {
  const places = placesOf(division);
  const below = Math.floor(value / division + 1e-9) * division;
  if (Math.abs(value - below) < division / 20) return `on the ${below.toFixed(places)} mark`;
  if (Math.abs(value - below - division) < division / 20) return `on the ${(below + division).toFixed(places)} mark`;
  return `between the ${below.toFixed(places)} and ${(below + division).toFixed(places)} marks`;
}
