// Copied from web/src/photosynthesis (same file name); keep the two in step.
// Limiting factors (docs/photosynthesis.md, "Limiting factors"): the rate
// of photosynthesis of a leaf from its light, its carbon(IV) oxide and its
// temperature, and which of the three is holding it back. No React here,
// so the graph, the tests and an Expo app share the same sums.
//
// The model is Blackman's law of limiting factors (1905), made smooth.
// Each factor alone would allow some greatest rate, in the same units:
//
// - light: the light-dependent stage, in proportion to the light (it is
//   driven by light and hardly affected by temperature);
// - carbon(IV) oxide: the supply of CO₂ to the Calvin cycle, in
//   proportion to its concentration;
// - temperature: how fast the Calvin cycle's enzymes can work, which
//   doubles for every 10 °C (Q10 = 2) up to an optimum near 33 °C and then
//   falls steeply as they are denatured.
//
// The rate is the smallest of the three, with the corner rounded off as a
// real leaf's is: (L⁻ᵖ + C⁻ᵖ + E⁻ᵖ)^(−1/p). Each factor's share of the
// limiting is then exact and simple: ∂ln rate/∂ln L = L⁻ᵖ / (L⁻ᵖ + C⁻ᵖ +
// E⁻ᵖ), and likewise for C and E. The shares add up to 1, and the limiting
// factor is the one with the largest share. "Increase the limiting factor and the rate goes up;
// increase any other and it does not" falls out of it.

export interface Conditions {
  // Light intensity, as a percentage of full tropical sunlight at noon.
  light: number;
  // Carbon(IV) oxide in the air, per cent by volume (air is about 0.04%).
  co2: number;
  // Temperature of the leaf, °C.
  temp: number;
}

export type Factor = 'light' | 'co2' | 'temp';
export const factors: readonly Factor[] = ['light', 'co2', 'temp'];

// What each slider covers, and its step.
export const ranges: Record<Factor, { min: number; max: number; step: number }> = {
  light: { min: 0, max: 100, step: 1 },
  co2: { min: 0, max: 0.2, step: 0.005 },
  temp: { min: 0, max: 50, step: 1 },
};

// An ordinary sunny morning in a farm in the tropics: air's CO₂, 25 °C.
export const air = 0.04;
export const start: Conditions = { light: 20, co2: air, temp: 25 };

// The three limits' constants, in "rate units" (the graph's 0 to 100).
// Chosen so that the familiar results hold: in ordinary air at 25 °C a
// leaf is light-saturated at about a third of full sun and CO₂ then
// limits (which is why greenhouses add CO₂); with 0.1% CO₂ or more,
// light or the enzymes limit instead.
export const lightPerPercent = 1.2;
export const co2PerPercent = 900;
export const enzymeMax = 100;
// How sharp the corner is: larger is closer to Blackman's sharp corner.
export const sharpness = 4;

// The enzymes' relative activity at T °C before scaling: Q10 = 2, times
// the fraction not yet denatured (half gone at 37 °C, almost all by 50 °C).
const raw = (t: number): number => 2 ** ((t - 25) / 10) / (1 + Math.exp((t - 37) / 3));
// The optimum, where d ln(raw)/dT = 0: ln2/10 = s/3 with s the denatured
// fraction's logistic, so s = 0.3 ln 2 and T = 37 + 3 ln(s / (1 − s)).
const s = 0.3 * Math.LN2;
export const optimum = 37 + 3 * Math.log(s / (1 - s));
const peak = raw(optimum);

// The enzymes' activity at t °C, 1 at the optimum.
export const activity = (t: number): number => raw(t) / peak;

// The greatest rate each factor alone would allow.
export function limits(c: Conditions): Record<Factor, number> {
  return {
    light: lightPerPercent * Math.max(0, c.light),
    co2: co2PerPercent * Math.max(0, c.co2),
    temp: enzymeMax * activity(c.temp),
  };
}

// The rate of photosynthesis (gross: all the oxygen made), 0 to 100.
export function rate(c: Conditions): number {
  const l = limits(c);
  // A limit of zero stops the process outright.
  if (l.light <= 0 || l.co2 <= 0 || l.temp <= 0) return 0;
  const sum = factors.reduce((acc, f) => acc + l[f] ** -sharpness, 0);
  return sum ** (-1 / sharpness);
}

// How much each factor is holding the rate back, as shares adding to 1.
// With no light (or no CO₂) that factor alone is to blame.
export function shares(c: Conditions): Record<Factor, number> {
  const l = limits(c);
  const zero = factors.find((f) => l[f] <= 0);
  if (zero) return { light: 0, co2: 0, temp: 0, [zero]: 1 };
  const parts = factors.map((f) => l[f] ** -sharpness);
  const total = parts.reduce((a, b) => a + b, 0);
  return { light: parts[0]! / total, co2: parts[1]! / total, temp: parts[2]! / total };
}

// Two factors share the limiting when the second holds back at least this
// much: the leaf is at the bend of the curve, where either would help.
export const shared = 0.25;

export interface Limiting {
  // The factor in shortest supply.
  factor: Factor;
  // A second factor when the leaf is near the bend, where both matter.
  with: Factor | null;
  // For temperature, which way it is wrong.
  temp: 'cold' | 'hot' | null;
}

// Which factor is limiting the rate under these conditions.
export function limiting(c: Conditions): Limiting {
  const sh = shares(c);
  const order = [...factors].sort((a, b) => sh[b] - sh[a]);
  const first = order[0]!;
  const second = order[1]!;
  const tempWay = (f: Factor | null) => (f === 'temp' ? (c.temp > optimum ? 'hot' : 'cold') : null);
  const other = sh[second] >= shared ? second : null;
  return { factor: first, with: other, temp: tempWay(first) ?? tempWay(other) };
}

// Respiration goes on all the time, in the light and in the dark, at a
// rate that also doubles every 10 °C (until it too is stopped by heat).
export const respirationAt25 = 5;
export const respiration = (t: number): number =>
  respirationAt25 * 2 ** ((t - 25) / 10) / (1 + Math.exp((t - 46) / 3));

// The compensation point: the light intensity at which photosynthesis
// just balances respiration (no oxygen or CO₂ given out or taken in
// overall). Null when photosynthesis never catches up.
export function compensation(c: Omit<Conditions, 'light'>): number | null {
  const need = respiration(c.temp);
  if (rate({ ...c, light: ranges.light.max }) <= need) return null;
  // The rate rises steadily with light, so halving the interval finds it.
  let lo = 0;
  let hi = ranges.light.max;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (rate({ ...c, light: mid }) < need) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// The curve of rate against one factor with the other two held, as
// points across that factor's whole range: what the graph draws.
export function curve(c: Conditions, along: Factor, points = 101): { x: number; rate: number; limiting: Factor }[] {
  const { min, max } = ranges[along];
  return Array.from({ length: points }, (_, i) => {
    const x = min + ((max - min) * i) / (points - 1);
    const at = { ...c, [along]: x };
    return { x, rate: rate(at), limiting: limiting(at).factor };
  });
}

// The words for each factor, as the learner reads them.
export const factorName: Record<Factor, string> = { light: 'Light intensity', co2: 'Carbon(IV) oxide', temp: 'Temperature' };
export const factorShort: Record<Factor, string> = { light: 'light', co2: 'CO₂', temp: 'temperature' };

// A condition's value as written beside its slider.
export function formatFactor(f: Factor, v: number): string {
  if (f === 'light') return `${Math.round(v)}% of full sun`;
  if (f === 'co2') return `${v.toFixed(3).replace(/0$/, '')}%`;
  return `${Math.round(v)} °C`;
}

// What to say about the limiting factor: why, and what would raise the rate.
export function explain(c: Conditions): string {
  const l = limiting(c);
  const r = rate(c);
  if (r < 0.5) {
    if (c.light <= 0) return 'There is no light, so the light-dependent stage cannot run and no oxygen is made. Light is limiting.';
    if (c.co2 <= 0) return 'There is no carbon(IV) oxide to fix, so the Calvin cycle stops and soon the light stage stops too. Carbon(IV) oxide is limiting.';
    return 'It is so hot that the enzymes are denatured: the leaf has almost stopped photosynthesising. Temperature is limiting.';
  }
  const why: Record<Factor, string> = {
    light: 'Light is limiting: the light-dependent stage cannot make ATP and NADPH any faster. More light would raise the rate; more CO₂ or warmth would not.',
    co2: 'Carbon(IV) oxide is limiting: the Calvin cycle is waiting for CO₂ to fix. More CO₂ would raise the rate; more light would not.',
    temp: l.temp === 'hot'
      ? 'Temperature is limiting: it is above the optimum and the enzymes of the Calvin cycle are being denatured. Cooling the leaf would raise the rate.'
      : c.temp > optimum - 6
        ? 'Temperature is limiting: the enzymes of the Calvin cycle are working almost as fast as they can, so the leaf is close to its greatest rate. Only warming it a little, towards the optimum, would raise the rate.'
        : 'Temperature is limiting: the enzymes of the Calvin cycle are working slowly in the cool. Warming the leaf towards the optimum would raise the rate.',
  };
  const both = l.with ? ` The leaf is near the bend of the curve, so ${factorShort[l.with]} is nearly limiting too: raising either helps a little.` : '';
  return why[l.factor] + both;
}
