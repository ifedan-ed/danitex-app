// Copied from web/src/labs/calorimetry.ts; keep the two in step. Only the imports differ.
// The calorimetry bench, apart from React (docs/labs-and-atlas.md): a
// copper calorimeter with stirrer and lid, its insulating jacket, a
// thermometer, a top-pan balance, and by mode a copper block in boiling
// water (the method of mixtures), pieces of melting ice and a cloth (the
// latent heat of ice), or an aluminium block with a heater, meters and the
// learner's stopwatch (the electrical method).
//
// The temperatures are worked step by step in time, in the same steps and
// the same order as the server (qbank.CalPotStep, CalBlockStep), so the
// bench never gives a reading the marker calls wrong; the same numbers are
// in both tests. Nothing is random: a temperature is out because the block
// was carried slowly, the water not stirred, the lid or the jacket left
// off, the ice added wet, the oil left out, the stopwatch started late, or
// the thermometer read at the wrong moment.

import type { Practical as PublicPractical } from '@/api/prep';
import { readNumber } from './read';

export type CalorimetryLab = NonNullable<NonNullable<PublicPractical['lab']>['calorimetry']>;
export type MixturesLab = NonNullable<CalorimetryLab['mixtures']>;
export type IceLab = NonNullable<CalorimetryLab['ice']>;
export type ElectricalLab = NonNullable<CalorimetryLab['electrical']>;

// The bench's own measures (qbank: calStep and the rest). The step is a
// twentieth of a second; the losses are in W K⁻¹, the rates in s⁻¹.
export const step = 0.05;
const lossLagged = 0.06;
const lossNoLid = 0.45;
const lossBare = 0.35;
const blockStill = 1.5;
const blockStir = 5.0;
const thermoStill = 0.02;
const thermoStir = 0.25;
const airCooling = 0.012;
const iceStill = 0.15;
const iceStir = 0.6;
const heaterC = 20.0;
const heaterOil = 3.0;
const heaterDry = 0.8;
const heaterLoss = 0.02;
const blockLagged = 0.05;
const blockBare = 0.6;
const thermoOil = 1 / 12;
const thermoDry = 1 / 60;
// A careful hand: the block carried in two seconds, a piece of ice every ten.
export const carefulCarry = 2.0;
export const carefulEvery = 10.0;
const longest = 1800;

// How the learner has the calorimeter: stirring, lid on, in its jacket.
export interface Setup { stir: boolean; lid: boolean; jacket: boolean }

// The calorimeter: its water (with any melted ice), the water's
// temperature (the copper's too), the thermometer, the block if it is in,
// and what is left of each piece of ice in it.
export interface Pot { water: number; temp: number; thermo: number; block: number; blockIn: boolean; ice: number[] }

export const loss = (s: Setup): number => lossLagged + (s.lid ? 0 : lossNoLid) + (s.jacket ? 0 : lossBare);

// One step of the calorimeter (qbank.CalPotStep): the block's heat in, the
// room's loss out, the ice's latent heat as it melts, the meltwater joining
// the water at 0 °C. cw, ccu in J g⁻¹ K⁻¹; blockJK the block's heat
// capacity; l in J g⁻¹.
export function potStep(p: Pot, room: number, calG: number, cw: number, ccu: number, blockJK: number, l: number, s: Setup): Pot {
  const c = p.water * cw + calG * ccu;
  const q = p.blockIn ? (s.stir ? blockStir : blockStill) * (p.block - p.temp) : 0;
  let melt = 0;
  let ice = p.ice;
  if (ice.length > 0) {
    const a = s.stir ? iceStir : iceStill;
    const left: number[] = [];
    for (const m of ice) {
      const dm = Math.min(m, (a * Math.pow(m, 2 / 3) * Math.max(p.temp, 0) * step) / l);
      melt += dm;
      if (m - dm > 1e-9) left.push(m - dm);
    }
    ice = left;
  }
  const heat = c * p.temp + (q - loss(s) * (p.temp - room)) * step - melt * l;
  return {
    water: p.water + melt,
    temp: heat / (c + melt * cw),
    thermo: p.thermo + (s.stir ? thermoStir : thermoStill) * (p.temp - p.thermo) * step,
    block: p.blockIn ? p.block - (q * step) / blockJK : p.block,
    blockIn: p.blockIn,
    ice,
  };
}

// The block's temperature after `seconds` in the air on its way across.
export const carried = (from: number, room: number, seconds: number): number => room + (from - room) * Math.exp(-airCooling * seconds);

// Specific heats in the units the steps take.
export const perGram = (lab: CalorimetryLab) => ({ cw: lab.water_c / 1000, ccu: lab.copper_c / 1000 });

// The pieces of ice in the dish, in the order they go in.
export const piecesOf = (ic: IceLab): number[] => ic.pieces_g ?? [];

const careful: Setup = { stir: true, lid: true, jacket: true };

// The highest the thermometer reads with the block carried in two seconds
// into waterG at room temperature, stirred, lidded, lagged (qbank.MixturePeak).
export function mixturePeak(lab: CalorimetryLab, waterG: number): number {
  const m = lab.mixtures as MixturesLab;
  const { cw, ccu } = perGram(lab);
  let p: Pot = { water: waterG, temp: lab.room_c, thermo: lab.room_c, block: carried(m.boil_c, lab.room_c, carefulCarry), blockIn: true, ice: [] };
  let best = p.thermo;
  for (let n = 0; n * step < longest; n += 1) {
    p = potStep(p, lab.room_c, m.calorimeter_g, cw, ccu, m.block_g * ccu, 1, careful);
    if (p.thermo > best) best = p.thermo;
    else if (p.thermo < best - 0.01) break;
  }
  return best;
}

// The lowest the thermometer reads with the dried pieces added one every
// ten seconds, stirred, lidded, lagged (qbank.IceLowest).
export function iceLowest(lab: CalorimetryLab): number {
  const ic = lab.ice as IceLab;
  const { cw, ccu } = perGram(lab);
  let p: Pot = { water: ic.water_g, temp: ic.warm_c, thermo: ic.warm_c, block: 0, blockIn: false, ice: [] };
  let low = p.thermo;
  let added = 0;
  for (let n = 0; n * step < longest; n += 1) {
    const pieces = piecesOf(ic);
    while (added < pieces.length && n * step >= added * carefulEvery - 1e-9) {
      p = { ...p, ice: [...p.ice, pieces[added] as number] };
      added += 1;
    }
    p = potStep(p, lab.room_c, ic.calorimeter_g, cw, ccu, 1, ic.latent_j_per_kg / 1000, careful);
    if (p.thermo < low) low = p.thermo;
    else if (added === piecesOf(ic).length && p.ice.length === 0 && p.thermo > low + 0.01) break;
  }
  return low;
}

// The electrical method's block: the heater, the block and the thermometer.
export interface Heated { heater: number; block: number; thermo: number }

// One step of the heated block (qbank.CalBlockStep).
export function blockStep(b: Heated, room: number, blockJK: number, power: number, oil: boolean, lagged: boolean): Heated {
  const q = (oil ? heaterOil : heaterDry) * (b.heater - b.block);
  return {
    heater: b.heater + ((power - q - heaterLoss * (b.heater - room)) * step) / heaterC,
    block: b.block + ((q - (lagged ? blockLagged : blockBare) * (b.block - room)) * step) / blockJK,
    thermo: b.thermo + (oil ? thermoOil : thermoDry) * (b.block - b.thermo) * step,
  };
}

const jkOf = (e: ElectricalLab) => (e.block_g * e.block_c) / 1000;

// The reading `seconds` after switch-on, oiled and lagged (qbank.HeaterReading).
export function heaterReading(lab: CalorimetryLab, seconds: number): number {
  const e = lab.electrical as ElectricalLab;
  let b: Heated = { heater: lab.room_c, block: lab.room_c, thermo: lab.room_c };
  for (let n = Math.round(seconds / step); n > 0; n -= 1) b = blockStep(b, lab.room_c, jkOf(e), e.volts * e.amps, true, true);
  return b.thermo;
}

// ---------------------------------------------------------------- the bench as it stands

// Where the calorimeter stands: on the balance, in its jacket, or on the bench.
export type Place = 'balance' | 'jacket' | 'bench';

export interface Bench {
  // The bench's clock: the wall (ms) it was last brought up to, its own
  // time (s) then, how fast it runs, and how far the physics has been
  // worked (whole steps).
  wall: number;
  time: number;
  speed: number;
  paused: boolean;
  worked: number;
  place: Place;
  lid: boolean;
  stir: boolean;
  pot: Pot | null;
  // The mixtures' block: in the boiling water, in the hand (since the wall
  // time it was lifted), or in the calorimeter.
  block: 'boiling' | 'air' | 'in';
  lifted: number;
  // The ice: how many pieces have gone in, and whether the next is dry in the hand.
  added: number;
  dried: boolean;
  // Since the block or the first piece went in: the highest and the lowest
  // the thread has reached.
  highest: number | null;
  lowest: number | null;
  // The electrical method.
  heated: Heated;
  oil: boolean;
  lagged: boolean;
  on: boolean;
  // The stopwatch: running since `started` (bench time), plus what it held.
  started: number | null;
  held: number;
}

export function newBench(lab: CalorimetryLab, wall: number): Bench {
  const room = lab.room_c;
  return { wall, time: 0, speed: 1, paused: false, worked: 0, place: 'bench', lid: false, stir: false, pot: null, block: 'boiling', lifted: 0,
    added: 0, dried: false, highest: null, lowest: null, heated: { heater: room, block: room, thermo: room }, oil: false, lagged: false, on: false,
    started: null, held: 0 };
}

export const setupOf = (b: Bench): Setup => ({ stir: b.stir, lid: b.lid, jacket: b.place === 'jacket' });

// One step of whatever is on the bench, with the highest and lowest kept.
function stepOnce(lab: CalorimetryLab, b: Bench): Bench {
  const { cw, ccu } = perGram(lab);
  if (lab.mode === 'electrical') {
    const e = lab.electrical as ElectricalLab;
    return { ...b, heated: blockStep(b.heated, lab.room_c, jkOf(e), b.on ? e.volts * e.amps : 0, b.oil, b.lagged) };
  }
  if (!b.pot) return b;
  const calG = lab.mode === 'ice' ? (lab.ice as IceLab).calorimeter_g : (lab.mixtures as MixturesLab).calorimeter_g;
  const blockJK = lab.mode === 'mixtures' ? (lab.mixtures as MixturesLab).block_g * ccu : 1;
  const l = lab.mode === 'ice' ? (lab.ice as IceLab).latent_j_per_kg / 1000 : 1;
  const pot = potStep(b.pot, lab.room_c, calG, cw, ccu, blockJK, l, setupOf(b));
  return { ...b, pot,
    highest: b.highest === null ? null : Math.max(b.highest, pot.thermo),
    lowest: b.lowest === null ? null : Math.min(b.lowest, pot.thermo) };
}

// advance brings the bench up to the wall clock, working whole steps.
export function advance(lab: CalorimetryLab, b: Bench, wall: number): Bench {
  const dt = b.paused ? 0 : (Math.max(0, wall - b.wall) / 1000) * b.speed;
  let next: Bench = { ...b, wall, time: b.time + dt };
  while (next.worked + step <= next.time + 1e-9) next = { ...stepOnce(lab, next), worked: next.worked + step };
  return next;
}

// What the thermometer reads now: the calorimeter's water, the room's air
// with nothing in it, or the heated block.
export function thermometer(lab: CalorimetryLab, b: Bench): number {
  if (lab.mode === 'electrical') return b.heated.thermo;
  return b.pot ? b.pot.thermo : lab.room_c;
}

// The balance: the calorimeter and all that is in it, while it stands on the pan.
export function balance(lab: CalorimetryLab, b: Bench): number {
  if (b.place !== 'balance') return 0;
  const calG = lab.mode === 'ice' ? (lab.ice as IceLab).calorimeter_g : (lab.mixtures as MixturesLab).calorimeter_g;
  const pot = b.pot;
  const block = lab.mode === 'mixtures' && b.block === 'in' ? (lab.mixtures as MixturesLab).block_g : 0;
  return calG + (pot ? pot.water + pot.ice.reduce((a, m) => a + m, 0) : 0) + block;
}

// A balance reads to 0.1 g.
export const grams = (g: number): string => (Math.round(g * 10) / 10).toFixed(1);

// Pouring in: a trial's water at room temperature, or the warm water at its
// temperature; the thermometer, in the air until now, starts at the room's.
// The lid comes off to pour.
export function pour(lab: CalorimetryLab, b: Bench, waterG: number): Bench {
  const temp = lab.mode === 'ice' ? (lab.ice as IceLab).warm_c : lab.room_c;
  return { ...b, lid: false, pot: { water: waterG, temp, thermo: lab.room_c, block: 0, blockIn: false, ice: [] } };
}

// The block lifted out of the boiling water, at this wall time.
export const lift = (b: Bench, wall: number): Bench => (b.block === 'boiling' ? { ...b, block: 'air', lifted: wall } : b);

// The block lowered in: it has cooled for the wall seconds it was in the
// hand (the hand is no quicker at a faster speed). The lid comes off to let it in.
export function lower(lab: CalorimetryLab, b: Bench, wall: number): { bench: Bench; carry: number } {
  const carry = Math.max(0, wall - b.lifted) / 1000;
  if (b.block !== 'air' || !b.pot) return { bench: b, carry };
  const m = lab.mixtures as MixturesLab;
  const pot = { ...b.pot, block: carried(m.boil_c, lab.room_c, carry), blockIn: true };
  return { bench: { ...b, block: 'in', lid: false, pot, highest: pot.thermo }, carry };
}

// A new trial: the calorimeter emptied and dried, the block back in the
// boiling water for its five minutes.
export const emptied = (b: Bench): Bench => ({ ...b, pot: null, block: 'boiling', lid: false, highest: null, lowest: null });

// The next piece of ice in: dried on the cloth, or wet from the dish with
// its meltwater, which joins the water at 0 °C.
export function addIce(lab: CalorimetryLab, b: Bench): { bench: Bench; wet: boolean } {
  const ic = lab.ice as IceLab;
  if (!b.pot || b.added >= piecesOf(ic).length) return { bench: b, wet: false };
  const { cw, ccu } = perGram(lab);
  let pot = b.pot;
  if (!b.dried) {
    const c = pot.water * cw + ic.calorimeter_g * ccu;
    pot = { ...pot, temp: (c * pot.temp) / (c + ic.wet_g * cw), water: pot.water + ic.wet_g };
  }
  pot = { ...pot, ice: [...pot.ice, piecesOf(ic)[b.added] as number] };
  return { bench: { ...b, pot, added: b.added + 1, dried: false, lowest: b.lowest ?? pot.thermo }, wet: !b.dried };
}

// The stopwatch, in bench time.
export const stopwatch = (b: Bench): number => b.held + (b.started === null ? 0 : b.time - b.started);
export const startWatch = (b: Bench): Bench => (b.started === null ? { ...b, started: b.time } : b);
export const stopWatch = (b: Bench): Bench => (b.started === null ? b : { ...b, held: stopwatch(b), started: null });
export const resetWatch = (b: Bench): Bench => ({ ...b, held: 0, started: null });

// What the bench has to tell the guide by itself (useBenchEvent): the
// thread steady at the water's temperature before anything goes in; past
// its highest with the block in; the ice all melted; past its lowest.
export function happening(lab: CalorimetryLab, b: Bench): { steady: boolean; highest: boolean; melted: boolean; lowest: boolean } {
  const pot = b.pot;
  const ice = lab.ice;
  const melted = !!pot && !!ice && b.added === piecesOf(ice).length && pot.ice.length === 0;
  return {
    steady: !!pot && !pot.blockIn && b.added === 0 && b.stir && Math.abs(pot.thermo - pot.temp) < 0.05,
    highest: !!pot && pot.blockIn && b.highest !== null && pot.thermo < b.highest - 0.05,
    melted,
    lowest: melted && b.lowest !== null && !!pot && pot.thermo > b.lowest + 0.05,
  };
}

// The trials of the method of mixtures: each row's given mass of water.
export interface Trial { row: number; shown: string; grams: number }

export function trialsOf(p: PublicPractical, m: MixturesLab): Trial[] {
  const out: Trial[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[m.water_column] ?? '';
    const v = readNumber(shown);
    if (v !== null && v > 0) out.push({ row: i, shown, grams: v });
  });
  return out;
}

// The electrical method's times: each row's given minute.
export interface Minute { row: number; shown: string; minutes: number }

export function minutesOf(p: PublicPractical, e: ElectricalLab): Minute[] {
  const out: Minute[] = [];
  (p.table?.rows ?? []).forEach((row, i) => {
    const shown = row?.[e.time_column] ?? '';
    const v = readNumber(shown);
    if (v !== null && v >= 0) out.push({ row: i, shown, minutes: v });
  });
  return out;
}

// How many pieces of ice are still in the dish.
export const piecesLeft = (ic: IceLab, b: Bench): number => piecesOf(ic).length - b.added;
