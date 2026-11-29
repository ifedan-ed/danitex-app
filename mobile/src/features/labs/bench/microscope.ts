// Copied from web/src/labs (same file name); keep the two in step.
// The light microscope's rules, apart from React (docs/labs-and-atlas.md):
// a compound microscope with three objectives, a coarse and a fine
// adjustment that raise and lower the stage, an eyepiece graticule, a stage
// micrometer and a slide of onion epidermis. Lengths on the stage are in
// micrometres; what is seen in the eyepiece is in graticule divisions,
// which is what one micrometre is worth depending on the objective. The
// lab's own calibration (epu_um for each objective) is the server's too
// (qbank.MicroscopeLab); the same numbers are in both tests. Nothing is
// random: a reading is out because the learner did not calibrate, misread
// where a wall falls, or measured out of focus.

import type { Practical as PublicPractical } from '@/api/prep';

export type MicroscopeLab = NonNullable<NonNullable<PublicPractical['lab']>['microscope']>;
export type Power = 4 | 10 | 40;
export type SlideKind = 'micrometer' | 'onion';

// The stage's height, in micrometres, at which the slide is in focus with
// the ×4 objective; the objectives are parfocal to within a few
// micrometres. How far each objective's front lens is from the slide when
// it is in focus (its working distance), and how deep its focus is.
export const focusHeight = 10000;
export const workingDistance: Record<Power, number> = { 4: 17000, 10: 7000, 40: 530 };
export const depthOfField: Record<Power, number> = { 4: 40, 10: 8, 40: 1 };
export const parfocal: Record<Power, number> = { 4: 0, 10: 3, 40: -2 };

// The coarse knob moves the stage 50 µm a click over 30 mm; the fine knob
// 1 µm a click over 150 µm either way.
export const coarseStep = 50;
export const coarseSteps = 600;
export const fineRange = 150;
// The stage's sideways travel, in µm, at 1 µm a click.
export const stageFrom = -1500;
export const stageTo = 3500;

// The field of view is 180 graticule divisions across whatever the
// objective: the graticule sits in the eyepiece, as the field stop does.
export const fieldRadius = 90;
export const graticuleDivisions = 100;

export interface Scope {
  lamp: boolean;
  power: Power;
  // The coarse knob's place, in clicks from the stage's lowest, and the fine knob's, in µm either way.
  coarse: number;
  fine: number;
  slide: SlideKind;
  // The point of the slide at the middle of the field, in µm along it.
  x: number;
  cracked: boolean;
}

export const newScope = (): Scope => ({ lamp: false, power: 4, coarse: 0, fine: 0, slide: 'onion', x: 700, cracked: false });

export const epuOf = (lab: MicroscopeLab, power: Power): number => lab.objectives?.find((o) => o.power === power)?.epu_um ?? 10;
export const powers = (lab: MicroscopeLab): Power[] => (lab.objectives ?? []).map((o) => o.power as Power);
export const height = (s: Scope): number => s.coarse * coarseStep + s.fine;
// How far the slide is from where this objective focuses: above it is positive.
export const defocus = (s: Scope): number => height(s) - (focusHeight + parfocal[s.power]);
// How far the objective's front lens is from the slide.
export const gap = (s: Scope, power: Power = s.power): number => workingDistance[power] - (height(s) - focusHeight);

// The stage moved by a knob, or an objective turned into place. An
// objective that would go into the slide stops against it and cracks it.
export function settle(next: Scope): Scope {
  const g = gap(next);
  if (g >= 0) return next;
  return { ...next, coarse: next.coarse - Math.ceil(-g / coarseStep), cracked: true };
}
export const turnCoarse = (s: Scope, to: number): Scope => settle({ ...s, coarse: Math.min(coarseSteps, Math.max(0, Math.round(to))) });
export const turnFine = (s: Scope, to: number): Scope => settle({ ...s, fine: Math.min(fineRange, Math.max(-fineRange, Math.round(to))) });
export const turnNosepiece = (s: Scope, power: Power): Scope => settle({ ...s, power });
export const moveSlide = (s: Scope, to: number): Scope => ({ ...s, x: Math.min(stageTo, Math.max(stageFrom, Math.round(to))) });
// A fresh slide of the other kind, or of the same one after a crack.
export const changeSlide = (s: Scope, slide: SlideKind): Scope => ({ ...s, slide, cracked: false });

// How the specimen looks: its blur, in graticule divisions, and how much of
// it shows at all. The graticule itself is always sharp.
export function look(s: Scope): { blur: number; shows: number; state: 'dark' | 'nothing' | 'faint' | 'blurred' | 'sharp' } {
  const off = Math.abs(defocus(s)) / depthOfField[s.power];
  if (!s.lamp) return { blur: 0, shows: 0, state: 'dark' };
  if (off > 40) return { blur: 6, shows: 0, state: 'nothing' };
  const blur = Math.min(6, Math.max(0, 0.35 * (off - 1)));
  if (off > 6) return { blur, shows: off > 20 ? 0.35 : 0.8, state: 'faint' };
  return { blur, shows: 1, state: off > 1 ? 'blurred' : 'sharp' };
}

export function fieldWords(s: Scope): string {
  const thing = s.slide === 'onion' ? 'The onion cells are' : 'The lines of the stage micrometer are';
  const crack = s.cracked ? 'The slide is cracked across. ' : '';
  const v = look(s);
  if (v.state === 'dark') return 'The field is dark: the lamp is off.';
  if (v.state === 'nothing') return `${crack}The field is bright, but nothing can be seen in it yet.`;
  if (v.state === 'faint') return `${crack}Faint shapes, badly blurred.`;
  return `${crack}${thing} ${v.state === 'blurred' ? 'slightly blurred' : 'in sharp focus'}.`;
}

// What watching from the side shows.
export function sideWords(s: Scope): string {
  const g = gap(s);
  const where = g <= 0 ? 'is touching the slide' : g < 1000 ? 'is less than a millimetre above the slide' : `is about ${Math.round(g / 1000)} mm above the slide`;
  return `The ×${s.power} objective ${where}.`;
}

// ---------------------------------------------------------------- the slides

export interface Cell { name?: string; from: number; to: number; y0: number; y1: number; nucleus: { x: number; y: number; r: number } }

// The onion epidermis: a row of long cells along the middle of the slide,
// with the four marked ones in it, and rows above and below set off from
// it like courses of bricks. Lengths in µm.
export function onion(lab: MicroscopeLab): Cell[] {
  const marked = lab.cells ?? [];
  const middle: { len: number; name?: string; nucleus?: number }[] = [];
  const plain = [210, 250, 236, 244, 226];
  marked.forEach((c, i) => { middle.push({ len: plain[i % plain.length] as number }); middle.push({ len: c.length_um, name: c.name, nucleus: c.nucleus_um }); });
  middle.push({ len: plain[marked.length % plain.length] as number });
  const out: Cell[] = [];
  let x = 0;
  middle.forEach((c, i) => {
    // A marked cell's nucleus sits on the middle line, where the graticule can be laid across it.
    const r = (c.nucleus ?? 17 + (i % 3) * 2) / 2;
    out.push({ name: c.name, from: x, to: x + c.len, y0: -28, y1: 28, nucleus: { x: x + c.len * (c.name ? 0.42 : 0.55), y: c.name ? 0 : (i % 2 ? 11 : -11), r } });
    x += c.len;
  });
  // The courses above and below, to the edge of the low-power field: ordinary cells, offset.
  const course = [228, 205, 255, 240, 215, 262, 222];
  for (let r = 1; r <= 18; r += 1) {
    for (const side of [-1, 1]) {
      const y0 = side < 0 ? -30 - r * 58 + 2 : 30 + (r - 1) * 58;
      const y1 = y0 + 56;
      let at = -40 - ((r * 97 + (side < 0 ? 31 : 0)) % 240);
      let k = 0;
      while (at < x + 200) {
        const len = course[(k + r + (side < 0 ? 3 : 0)) % course.length] as number;
        out.push({ from: at, to: at + len, y0, y1, nucleus: { x: at + len * (0.3 + (k % 3) * 0.2), y: (y0 + y1) / 2 + (k % 2 ? 9 : -9), r: 8 + (k % 3) } });
        at += len;
        k += 1;
      }
    }
  }
  return out;
}

// The stage micrometer: 1 mm ruled in 100 divisions.
export const micrometerLines = (lab: MicroscopeLab): number[] =>
  Array.from({ length: Math.round(1000 / lab.stage_division_um) + 1 }, (_, k) => k * lab.stage_division_um);

// Where a point of the slide is seen, in graticule divisions from the
// middle of the field; the graticule runs from −50 (its 0) to +50 (its 100).
export const seenAt = (lab: MicroscopeLab, s: Scope, u: number): number => (u - s.x) / epuOf(lab, s.power);
export const graticuleAt = (p: number): number => p - graticuleDivisions / 2;
// The slide's place that puts a point of it under a mark of the graticule.
export const lineUp = (lab: MicroscopeLab, s: Scope, u: number, mark: number): number => u - graticuleAt(mark) * epuOf(lab, s.power);
