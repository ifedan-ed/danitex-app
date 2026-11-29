// Copied from web/src/electricity (same file name); keep the two in step.
// Changed here: thousands commas by format.ts, not toLocaleString.
// The questions of each lesson and how an answer is marked. A question is
// made from a seed, so a round can be made again exactly (the tests do)
// and a new round has new numbers. Every question carries its working, in
// the lines a marking scheme would want.

import { grouped } from './format';
import { rng, shuffled } from './random';
import type { LessonId } from './lessons';

export interface NumberQuestion {
  kind: 'number';
  ask: string;
  // What the answer is in ("A", "Ω", "kWh"); "₦" is written before the number.
  unit: string;
  answer: number;
  working: readonly string[];
}

export interface ChoiceQuestion {
  kind: 'choice';
  ask: string;
  options: readonly string[];
  // Which option is right.
  answer: number;
  working: readonly string[];
}

export type Question = NumberQuestion | ChoiceQuestion;

type Rand = () => number;
type Maker = (r: Rand) => Question;

const pick = <T,>(r: Rand, list: readonly T[]): T => list[Math.floor(r() * list.length)] as T;

// A number as it is written in working: to three significant figures, with no trailing noughts.
export function fmt(x: number): string {
  if (Math.abs(x) >= 1000) return grouped(Math.round(x));
  return String(Number(x.toPrecision(3)));
}

export function showAnswer(q: Question): string {
  if (q.kind === 'choice') return q.options[q.answer] as string;
  return q.unit === '₦' ? `₦${fmt(q.answer)}` : `${fmt(q.answer)} ${q.unit}`;
}

const num = (ask: string, unit: string, answer: number, working: string[]): NumberQuestion => ({ kind: 'number', ask, unit, answer, working });

// A question with one right answer and the wrong ones, shuffled.
function choice(r: Rand, ask: string, right: string, wrong: readonly string[], why: string): ChoiceQuestion {
  const options = shuffled([right, ...wrong], Math.floor(r() * 1e9));
  return { kind: 'choice', ask, options, answer: options.indexOf(right), working: [why] };
}

const MAINS = 240;

const basics: Maker[] = [
  (r) => {
    const i = pick(r, [0.2, 0.5, 1.5, 2, 3, 4]);
    if (r() < 0.4) {
      const m = pick(r, [2, 3, 5, 10]);
      return num(`A current of ${i} A flows through a lamp for ${m} minutes. How much charge passes through the lamp?`, 'C', i * m * 60,
        ['Q = I × t, with t in seconds', `t = ${m} × 60 = ${m * 60} s`, `Q = ${i} A × ${m * 60} s = ${fmt(i * m * 60)} C`]);
    }
    const t = pick(r, [10, 20, 30, 60, 120]);
    return num(`A current of ${i} A flows for ${t} s. How much charge passes?`, 'C', i * t, ['Q = I × t', `Q = ${i} A × ${t} s = ${fmt(i * t)} C`]);
  },
  (r) => {
    const [q, t] = pick(r, [[60, 30], [120, 60], [15, 5], [240, 120], [9, 6], [30, 60], [45, 90]] as const);
    return num(`${q} C of charge passes a point in a wire in ${t} s. What is the current?`, 'A', q / t, ['I = Q ÷ t', `I = ${q} C ÷ ${t} s = ${fmt(q / t)} A`]);
  },
  (r) => {
    const [w, q] = pick(r, [[12, 4], [30, 20], [45, 30], [9, 6], [24, 2], [600, 5]] as const);
    return num(`${w} J of energy is given up when ${q} C of charge passes through a bulb. What is the p.d. across the bulb?`, 'V', w / q,
      ['V = W ÷ Q (energy for each coulomb)', `V = ${w} J ÷ ${q} C = ${fmt(w / q)} V`]);
  },
  (r) => {
    const [v, i] = pick(r, [[3, 0.2], [6, 0.5], [12, 3], [1.5, 0.25], [240, 2], [9, 0.3]] as const);
    return num(`The p.d. across a bulb is ${v} V and the current through it is ${i} A. What is its resistance?`, 'Ω', v / i, ['R = V ÷ I', `R = ${v} V ÷ ${i} A = ${fmt(v / i)} Ω`]);
  },
  (r) => {
    const [q, i] = pick(r, [[60, 2], [90, 0.5], [300, 5], [12, 0.4], [36, 1.5]] as const);
    return num(`How long does a current of ${i} A take to move ${q} C of charge past a point?`, 's', q / i, ['Q = I × t, so t = Q ÷ I', `t = ${q} C ÷ ${i} A = ${fmt(q / i)} s`]);
  },
  (r) => choice(r, 'In the wires of a circuit, which way do the electrons move?',
    'From the − terminal of the cell, round the circuit, to the + terminal',
    ['From the + terminal of the cell, round the circuit, to the − terminal', 'Out of both terminals towards the bulb', 'They do not move; only energy moves'],
    'Electrons are negative, so they are pushed away from the − terminal and drawn to the + terminal. Conventional current is drawn the other way, from + to −.'),
  (r) => choice(r, 'Which way is conventional current drawn in a circuit?',
    'From the + terminal of the cell, round the circuit, to the − terminal',
    ['From the − terminal of the cell, round the circuit, to the + terminal', 'From both terminals to the bulb', 'In whichever direction the electrons move'],
    'Conventional current is from + to − outside the cell. It is the direction used in every circuit diagram and rule. Electrons move the opposite way.'),
  (r) => {
    const i = pick(r, [0.2, 0.3, 0.5, 1.2]);
    return choice(r, `An ammeter just before a lit bulb reads ${i} A. What does an ammeter just after the bulb read?`,
      `${i} A`, [`Less than ${i} A, because the bulb uses up some current`, '0 A, because the bulb uses up all the current', `More than ${i} A`],
      'Current is not used up. The charge that enters the bulb each second leaves it each second. What the charge gives up in the bulb is energy.');
  },
  (r) => {
    const [what, unit] = pick(r, [['electric charge', 'coulomb'], ['electric current', 'ampere'], ['potential difference', 'volt'], ['resistance', 'ohm']] as const);
    return choice(r, `Which is the unit of ${what}?`, unit, ['coulomb', 'ampere', 'volt', 'ohm', 'watt'].filter((u) => u !== unit).slice(0, 3),
      'Charge is in coulombs (C), current in amperes (A), p.d. and e.m.f. in volts (V), resistance in ohms (Ω).');
  },
  (r) => choice(r, 'A bulb is lit. The switch is opened and the bulb goes out. Why?',
    'The gap breaks the complete path, so charge stops flowing everywhere in the circuit at once',
    ['The charge in the wire beyond the switch is quickly used up', 'The cell stops making charge', 'Current still flows, but too slowly to light the bulb'],
    'Current needs a complete conducting path from one terminal of the cell to the other. A gap anywhere stops the flow everywhere.'),
  (r) => choice(r, 'Which of these is something the water-pipe picture of a circuit gets wrong?',
    'If a wire is cut, charge pours out of the cut end as water would from a pipe',
    ['A pump pushing water round is like a cell pushing charge round', 'A narrow pipe lets less water through, as a resistor lets less current through', 'In a single loop, the same amount of water passes every point each second'],
    'Charge does not spill from a cut wire: the flow simply stops everywhere. The other three are where the picture works.'),
  (r) => choice(r, 'A p.d. of 1 volt between two points means that',
    '1 joule of energy is given up by each coulomb that passes between them',
    ['1 coulomb passes between them each second', '1 ampere flows for each ohm between them', '1 joule of energy is given up each second'],
    'V = W ÷ Q, so 1 V = 1 J per coulomb. (1 coulomb each second is 1 ampere; 1 joule each second is 1 watt.)'),
  (r) => choice(r, 'A current of 1 ampere means that',
    '1 coulomb of charge passes a point each second',
    ['1 joule of energy passes a point each second', '1 electron passes a point each second', '1 volt is needed for each ohm'],
    'I = Q ÷ t, so 1 A = 1 C per second.'),
];

const series: Maker[] = [
  (r) => {
    const [a, b, c] = shuffled([2, 3, 4, 5, 6, 8, 10, 12], Math.floor(r() * 1e9)) as [number, number, number];
    return num(`Resistors of ${a} Ω, ${b} Ω and ${c} Ω are connected in series. What is their total resistance?`, 'Ω', a + b + c,
      ['In series, R = R₁ + R₂ + R₃', `R = ${a} + ${b} + ${c} = ${a + b + c} Ω`]);
  },
  (r) => {
    const [a, b] = pick(r, [[6, 3], [4, 12], [10, 15], [20, 30], [6, 12], [8, 8], [12, 24], [3, 1.5]] as const);
    const total = (a * b) / (a + b);
    return num(`Resistors of ${a} Ω and ${b} Ω are connected in parallel. What is their combined resistance?`, 'Ω', total,
      ['In parallel, 1/R = 1/R₁ + 1/R₂, so for two resistors R = (R₁ × R₂) ÷ (R₁ + R₂)', `R = (${a} × ${b}) ÷ (${a} + ${b}) = ${a * b} ÷ ${a + b} = ${fmt(total)} Ω`, 'The answer is less than the smaller resistor, as it always is in parallel.']);
  },
  (r) => {
    const [v, a, b] = pick(r, [[12, 2, 4], [6, 4, 8], [9, 6, 12], [12, 10, 14], [24, 3, 5], [3, 2, 4]] as const);
    const i = v / (a + b);
    if (r() < 0.5) {
      return num(`A ${v} V battery of negligible internal resistance is connected to a ${a} Ω and a ${b} Ω resistor in series. What current flows?`, 'A', i,
        [`Total resistance = ${a} + ${b} = ${a + b} Ω`, `I = V ÷ R = ${v} ÷ ${a + b} = ${fmt(i)} A`, 'It is the same current in both resistors.']);
    }
    return num(`A ${v} V battery of negligible internal resistance is connected to a ${a} Ω and a ${b} Ω resistor in series. What is the p.d. across the ${b} Ω resistor?`, 'V', i * b,
      [`Total resistance = ${a} + ${b} = ${a + b} Ω`, `I = ${v} ÷ ${a + b} = ${fmt(i)} A, the same in both`, `V = I × R = ${fmt(i)} × ${b} = ${fmt(i * b)} V`, `(The ${a} Ω resistor has the other ${fmt(i * a)} V: the two add up to ${v} V.)`]);
  },
  (r) => {
    const [v, a, b] = pick(r, [[12, 6, 3], [6, 4, 12], [24, 8, 12], [12, 10, 15], [6, 2, 3]] as const);
    if (r() < 0.5) {
      return num(`A ${a} Ω and a ${b} Ω resistor are connected in parallel across a ${v} V battery of negligible internal resistance. What is the current through the ${a} Ω resistor?`, 'A', v / a,
        [`In parallel each resistor has the full ${v} V across it.`, `I = V ÷ R = ${v} ÷ ${a} = ${fmt(v / a)} A`]);
    }
    return num(`A ${a} Ω and a ${b} Ω resistor are connected in parallel across a ${v} V battery of negligible internal resistance. What current does the battery supply?`, 'A', v / a + v / b,
      [`Each resistor has the full ${v} V across it.`, `Through ${a} Ω: ${v} ÷ ${a} = ${fmt(v / a)} A. Through ${b} Ω: ${v} ÷ ${b} = ${fmt(v / b)} A.`, `The battery supplies both: ${fmt(v / a)} + ${fmt(v / b)} = ${fmt(v / a + v / b)} A`]);
  },
  (r) => {
    const [a, b] = pick(r, [[0.3, 0.5], [1.2, 0.8], [0.25, 0.4], [2, 1.5]] as const);
    return num(`Two lamps are in parallel. The current in one is ${a} A and in the other ${b} A. What current leaves the battery?`, 'A', a + b,
      ['The current from the battery divides between the branches, so the branch currents add up to it.', `I = ${a} + ${b} = ${fmt(a + b)} A`]);
  },
  (r) => {
    const [a, b] = pick(r, [[1.2, 1.8], [2.5, 3.5], [4, 2], [0.9, 0.6]] as const);
    return num(`Two different bulbs are in series. The p.d. across one is ${a} V and across the other ${b} V. What is the p.d. across the two together?`, 'V', a + b,
      ['In series the p.d.s add up to the p.d. across the whole.', `V = ${a} + ${b} = ${fmt(a + b)} V`]);
  },
  (r) => choice(r, 'Two bulbs are in series and lit. The filament of one breaks. What happens to the other?',
    'It goes out', ['It gets brighter', 'It stays as bright as before', 'It gets dimmer but stays lit'],
    'In series there is one path. A break anywhere in it stops the current everywhere.'),
  (r) => choice(r, 'Two bulbs are in parallel across a battery and lit. The filament of one breaks. What happens to the other?',
    'It stays lit', ['It goes out', 'It blows too', 'It flashes on and off'],
    'Each bulb is on its own branch across the battery. The other branch is still a complete path with the same p.d. across it.'),
  (r) => choice(r, 'Why are the lamps and sockets of a house wired in parallel?',
    'Each gets the full mains p.d. and can be switched on and off without affecting the others',
    ['So that the same current passes through every appliance', 'So that the mains p.d. is shared out among the appliances', 'Because parallel wiring draws less current from the supply'],
    'In parallel every appliance is connected straight across the supply: full p.d. each, a switch each, and one failing does not put out the rest.'),
  (r) => choice(r, 'Two identical bulbs are in series with one cell. Compared with one of the bulbs alone on the same cell, each is',
    'dimmer', ['brighter', 'just as bright', 'not lit at all'],
    'Two filaments one after the other have twice the resistance, so the current is about half, and the cell’s p.d. is shared between them.'),
  (r) => choice(r, 'What is the same for every component connected in parallel?',
    'The p.d. across each', ['The current through each', 'The resistance of each', 'The power of each'],
    'Components in parallel are joined between the same two points, so each has the same p.d. across it. The current divides among them.'),
  (r) => choice(r, 'What is the same for every component connected in series?',
    'The current through each', ['The p.d. across each', 'The resistance of each', 'The power of each'],
    'In series there is only one path, so the same current passes through each component in turn. The p.d. is shared among them.'),
  (r) => choice(r, 'A third lamp is switched on in parallel with two that are already lit. What happens to the total resistance of the circuit and the current from the supply?',
    'The resistance falls and the current rises', ['The resistance rises and the current falls', 'Both rise', 'Neither changes'],
    'Each added branch is one more path for current, so the combined resistance falls and the supply gives more current. This is why too many appliances on one cable overheat it.'),
];

const meters: Maker[] = [
  (r) => choice(r, 'To measure the current through a bulb, an ammeter is connected',
    'in series with the bulb', ['in parallel with the bulb', 'across the cell', 'in place of the bulb'],
    'All the charge passing through the bulb must pass through the ammeter too, so it is put in the same path: in series.'),
  (r) => choice(r, 'To measure the p.d. across a bulb, a voltmeter is connected',
    'in parallel with the bulb, across its two ends', ['in series with the bulb', 'in series with the cell', 'in place of the switch'],
    'A p.d. is between two points, so the voltmeter is joined to those two points: across the bulb.'),
  (r) => choice(r, 'Why is an ammeter made with a very low resistance?',
    'So that putting it in the circuit hardly changes the current it is there to measure',
    ['So that almost no current passes through it', 'So that it can be connected across a component', 'So that it uses a lot of energy'],
    'An ammeter is in series, so its resistance adds to the circuit’s. The lower it is, the less it reduces the current.'),
  (r) => choice(r, 'Why is a voltmeter made with a very high resistance?',
    'So that it takes almost no current away from the component it is across',
    ['So that it reduces the current in the circuit', 'So that it can be connected in series', 'So that it reads the e.m.f. of the cell'],
    'A voltmeter is a second path beside the component. The higher its resistance, the less current takes that path, and the less the circuit is disturbed.'),
  (r) => choice(r, 'By mistake an ammeter is connected across (in parallel with) a lit bulb. What happens?',
    'A very large current passes through the ammeter, which may blow its fuse or damage it, and the bulb goes out',
    ['Nothing: it reads the current through the bulb', 'It reads the p.d. across the bulb', 'It reads zero and the bulb gets brighter'],
    'The ammeter’s resistance is almost nothing, so it is a short circuit across the bulb: nearly all the current takes that path.'),
  (r) => choice(r, 'By mistake a voltmeter is connected in series with a bulb and a 1.5 V cell. What is seen?',
    'The bulb does not light and the voltmeter reads about 1.5 V',
    ['The bulb lights normally and the voltmeter reads 0 V', 'The bulb lights brightly and the voltmeter is damaged', 'The bulb lights dimly and the voltmeter reads about 0.75 V'],
    'The voltmeter’s very high resistance lets almost no current pass, so the bulb stays out. Having nearly all the resistance, the voltmeter has nearly all the cell’s e.m.f. across it.'),
  (r) => choice(r, 'A voltmeter is connected across a cell that is not driving any current. It reads the cell’s',
    'e.m.f.', ['internal resistance', 'lost volts', 'terminal p.d. on load, which is less than the e.m.f.'],
    'With no current there are no lost volts (I × r = 0), so the p.d. across the terminals equals the e.m.f.'),
  (r) => choice(r, 'On a moving-coil ammeter, the + (red) terminal must be connected',
    'on the side leading to the + terminal of the cell', ['on the side leading to the − terminal of the cell', 'to the earth', 'to either side; it makes no difference'],
    'Conventional current must enter the meter at its + terminal. The other way round, the needle is pushed backwards against its stop.'),
  (r) => {
    const [e, ri, i] = pick(r, [[1.5, 0.5, 0.2], [12, 0.5, 4], [6, 1, 1.5], [9, 2, 0.5], [3, 0.5, 1]] as const);
    return num(`A cell of e.m.f. ${e} V and internal resistance ${ri} Ω drives a current of ${i} A. What is the p.d. across its terminals?`, 'V', e - i * ri,
      ['E = V + Ir, so V = E − Ir', `Lost volts = I × r = ${i} × ${ri} = ${fmt(i * ri)} V`, `V = ${e} − ${fmt(i * ri)} = ${fmt(e - i * ri)} V`]);
  },
  (r) => {
    const [e, v, i] = pick(r, [[1.5, 1.2, 0.6], [12, 10, 4], [6, 5, 0.5], [9, 7.5, 1.5], [2, 1.6, 0.2]] as const);
    return num(`A voltmeter across a battery reads ${e} V when no current is drawn and ${v} V when the battery drives ${i} A. What is the battery’s internal resistance?`, 'Ω', (e - v) / i,
      ['E = V + Ir, so r = (E − V) ÷ I', `Lost volts = ${e} − ${v} = ${fmt(e - v)} V`, `r = ${fmt(e - v)} ÷ ${i} = ${fmt((e - v) / i)} Ω`]);
  },
  (r) => {
    const [e, ri, ro] = pick(r, [[12, 1, 5], [6, 0.5, 2.5], [1.5, 0.5, 7], [9, 1, 8], [4.5, 1.5, 7.5]] as const);
    return num(`A battery of e.m.f. ${e} V and internal resistance ${ri} Ω is connected to a ${ro} Ω resistor. What current flows?`, 'A', e / (ri + ro),
      ['The internal resistance is in series with the resistor: I = E ÷ (R + r)', `I = ${e} ÷ (${ro} + ${ri}) = ${e} ÷ ${ro + ri} = ${fmt(e / (ri + ro))} A`]);
  },
  (r) => {
    const [ri, i] = pick(r, [[0.5, 2], [2, 0.25], [1.5, 0.4], [0.2, 5]] as const);
    return num(`A cell of internal resistance ${ri} Ω drives a current of ${i} A. How many volts are lost inside the cell?`, 'V', ri * i,
      ['Lost volts = I × r', `= ${i} × ${ri} = ${fmt(ri * i)} V`]);
  },
];

const ohm: Maker[] = [
  (r) => {
    const [i, res] = pick(r, [[0.5, 12], [2, 6], [0.2, 15], [3, 4], [0.25, 8]] as const);
    return num(`A current of ${i} A flows through a ${res} Ω resistor. What is the p.d. across it?`, 'V', i * res, ['V = I × R', `V = ${i} × ${res} = ${fmt(i * res)} V`]);
  },
  (r) => {
    const [v, res] = pick(r, [[12, 4], [6, 12], [240, 60], [9, 6], [1.5, 10]] as const);
    return num(`A p.d. of ${v} V is applied across a ${res} Ω resistor. What current flows?`, 'A', v / res, ['I = V ÷ R', `I = ${v} ÷ ${res} = ${fmt(v / res)} A`]);
  },
  (r) => {
    const [v, i] = pick(r, [[12, 0.5], [6, 1.5], [240, 4], [4.5, 0.3], [2.4, 0.12]] as const);
    return num(`A p.d. of ${v} V across a wire drives a current of ${i} A through it. What is the wire’s resistance?`, 'Ω', v / i, ['R = V ÷ I', `R = ${v} ÷ ${i} = ${fmt(v / i)} Ω`]);
  },
  (r) => {
    const [v, ma] = pick(r, [[6, 20], [3, 15], [12, 4], [1.5, 5], [9, 30]] as const);
    return num(`A p.d. of ${v} V drives a current of ${ma} mA through a resistor. What is its resistance?`, 'Ω', v / (ma / 1000),
      [`Change the current to amperes first: ${ma} mA = ${ma} ÷ 1000 = ${ma / 1000} A`, `R = V ÷ I = ${v} ÷ ${ma / 1000} = ${fmt(v / (ma / 1000))} Ω`]);
  },
  (r) => {
    const [v1, i1, v2] = pick(r, [[2, 0.4, 5], [3, 0.2, 9], [6, 1.5, 2], [4, 0.5, 10]] as const);
    return num(`A p.d. of ${v1} V drives ${i1} A through a resistor that obeys Ohm’s law. What current will ${v2} V drive through it, at the same temperature?`, 'A', (i1 * v2) / v1,
      [`R = V ÷ I = ${v1} ÷ ${i1} = ${fmt(v1 / i1)} Ω, and it stays the same`, `I = V ÷ R = ${v2} ÷ ${fmt(v1 / i1)} = ${fmt((i1 * v2) / v1)} A`, 'Or: the current is proportional to the p.d., so it changes by the same factor.']);
  },
  (r) => {
    const res = pick(r, [5, 8, 12, 20, 2.5]);
    const vs = [1, 2, 3].map((k) => k * pick(r, [1, 2]));
    const rows = [...new Set(vs)].map((v) => `${v.toFixed(1)} V, ${fmt(v / res)} A`);
    return num(`In an experiment on a wire the readings of p.d. and current were: ${rows.join('; ')}. What is the resistance of the wire?`, 'Ω', res,
      ['R = V ÷ I for any pair of readings (or the slope of the graph of V against I)', `R = ${rows[0]?.replace(' V, ', ' ÷ ').replace(' A', '')} = ${fmt(res)} Ω`]);
  },
  (r) => choice(r, 'Ohm’s law says that the current through a metallic conductor is directly proportional to the p.d. across it, provided that',
    'its temperature and other physical conditions stay constant',
    ['its resistance keeps changing', 'the current is small', 'the conductor is connected in series'],
    'The law holds only while the temperature (and other physical conditions) do not change, because a metal’s resistance rises as it gets hotter.'),
  (r) => choice(r, 'For a conductor that obeys Ohm’s law, a graph of p.d. (V) against current (I) is',
    'a straight line through the origin, whose slope is the resistance',
    ['a straight line through the origin, whose slope is the current', 'a curve that gets steeper', 'a horizontal straight line'],
    'V = IR with R constant is a straight line through the origin. Slope = V ÷ I = R.'),
  (r) => choice(r, 'The p.d. across a resistor at constant temperature is doubled. The current through it',
    'doubles', ['halves', 'stays the same', 'becomes four times as large'],
    'I = V ÷ R with R constant: the current is directly proportional to the p.d.'),
  (r) => choice(r, 'Which of these does not obey Ohm’s law?',
    'A filament lamp as it heats up',
    ['A constantan wire kept at a steady temperature', 'A copper wire kept at a steady temperature', 'A fixed resistor kept cool'],
    'A filament gets much hotter as the current rises, and its resistance rises with it, so V ÷ I does not stay constant. So do diodes and electrolytes: they are non-ohmic.'),
  (r) => choice(r, 'A rheostat is used in the Ohm’s law experiment to',
    'change the current in the circuit', ['measure the current', 'measure the p.d.', 'supply the e.m.f.'],
    'A rheostat is a variable resistor. Sliding its contact changes the resistance in the circuit, and so the current, to give a set of readings.'),
];

const tariffs = [50, 60, 65, 70, 100, 200];

const energy: Maker[] = [
  (r) => {
    const [i, v] = pick(r, [[0.25, 240], [5, 240], [2, 12], [0.3, 2.5], [4, 220]] as const);
    return num(`An appliance takes a current of ${i} A from a ${v} V supply. What is its power?`, 'W', i * v, ['P = I × V', `P = ${i} × ${v} = ${fmt(i * v)} W`]);
  },
  (r) => {
    const [i, res] = pick(r, [[2, 5], [3, 10], [0.5, 8], [4, 2.5]] as const);
    return num(`A current of ${i} A flows through a ${res} Ω heating coil. At what rate is energy turned into heat?`, 'W', i * i * res, ['P = I² × R', `P = ${i}² × ${res} = ${fmt(i * i)} × ${res} = ${fmt(i * i * res)} W`]);
  },
  (r) => {
    const [v, res] = pick(r, [[12, 6], [240, 960], [6, 4], [10, 25], [240, 57.6]] as const);
    return num(`A ${res} Ω resistor is connected across a ${v} V supply. What power does it take?`, 'W', (v * v) / res, ['P = V² ÷ R', `P = ${v}² ÷ ${res} = ${fmt(v * v)} ÷ ${res} = ${fmt((v * v) / res)} W`]);
  },
  (r) => {
    const [p, m] = pick(r, [[60, 5], [100, 10], [1000, 2], [40, 30], [1500, 4]] as const);
    return num(`How much energy, in joules, does a ${p} W appliance use in ${m} minutes?`, 'J', p * m * 60,
      ['E = P × t, with t in seconds', `t = ${m} × 60 = ${m * 60} s`, `E = ${p} × ${m * 60} = ${fmt(p * m * 60)} J`]);
  },
  (r) => {
    const [i, v, t] = pick(r, [[2, 12, 60], [0.5, 240, 30], [3, 6, 100], [0.2, 1.5, 300]] as const);
    return num(`A current of ${i} A flows through a lamp for ${t} s, with a p.d. of ${v} V across it. How much energy does the lamp use?`, 'J', i * v * t, ['E = I × V × t', `E = ${i} × ${v} × ${t} = ${fmt(i * v * t)} J`]);
  },
  (r) => {
    const [p, h]: readonly [number, number] = pick(r, [[1000, 3], [2000, 0.5], [100, 12], [60, 10], [1500, 2], [75, 8]] as const);
    return num(`How many kilowatt-hours does a ${p} W appliance use in ${h} ${h === 1 ? 'hour' : 'hours'}?`, 'kWh', (p / 1000) * h,
      ['Energy in kWh = power in kW × time in hours', `${p} W = ${p / 1000} kW`, `Energy = ${p / 1000} × ${h} = ${fmt((p / 1000) * h)} kWh`]);
  },
  (r) => {
    const [name, p, h] = pick(r, [['A 100 W television', 100, 5], ['A 1500 W electric kettle', 1500, 2], ['A 60 W lamp', 60, 10], ['A 2000 W water heater', 2000, 1], ['A 75 W ceiling fan', 75, 8], ['A 1000 W electric iron', 1000, 0.5]] as const);
    const t = pick(r, tariffs);
    const kwh = (p / 1000) * h * 30;
    return num(`${name} is used for ${h === 0.5 ? 'half an hour' : `${h} ${h === 1 ? 'hour' : 'hours'}`} every day. At ₦${t} per kWh, what does it cost to run for 30 days?`, '₦', kwh * t,
      [`Energy each day = ${p / 1000} kW × ${h} h = ${fmt((p / 1000) * h)} kWh`, `In 30 days = ${fmt((p / 1000) * h)} × 30 = ${fmt(kwh)} kWh`, `Cost = ${fmt(kwh)} kWh × ₦${t} = ₦${fmt(kwh * t)}`]);
  },
  (r) => {
    const [a, b] = pick(r, [[4520, 4680], [10250, 10335], [873, 1073], [31046, 31092]] as const);
    const t = pick(r, tariffs);
    return num(`A meter read ${a} kWh at the start of a month and ${b} kWh at the end. At ₦${t} per kWh, what is the cost of the energy used?`, '₦', (b - a) * t,
      [`Units used = ${b} − ${a} = ${b - a} kWh`, `Cost = ${b - a} × ₦${t} = ₦${fmt((b - a) * t)}`]);
  },
  (r) => {
    const [p, v] = pick(r, [[1000, 240], [60, 240], [2400, 240], [1200, 240], [100, 200]] as const);
    return num(`An appliance is marked ${v} V, ${p} W. What current does it take when working normally?`, 'A', p / v, ['P = I × V, so I = P ÷ V', `I = ${p} ÷ ${v} = ${fmt(p / v)} A`]);
  },
  (r) => choice(r, 'One “unit” of electricity on a meter or a bill is',
    '1 kilowatt-hour', ['1 kilowatt', '1 joule', '1 ampere flowing for 1 hour'],
    'The unit is the kilowatt-hour (kWh): the energy a 1 kW appliance uses in 1 hour.'),
  (r) => choice(r, 'How many joules are there in 1 kWh?',
    '3 600 000 J (3.6 × 10⁶ J)', ['1000 J', '3600 J', '60 000 J'],
    '1 kWh = 1000 W × 3600 s = 3 600 000 J = 3.6 MJ.'),
  (r) => choice(r, 'The kilowatt-hour is a unit of',
    'energy', ['power', 'current', 'charge'],
    'Kilowatt is power; kilowatt × hours is power × time, which is energy.'),
  (r) => choice(r, 'Which uses more energy: a 2000 W kettle on for 15 minutes, or a 100 W lamp on for 6 hours?',
    'The lamp: 0.6 kWh against the kettle’s 0.5 kWh', ['The kettle: 2000 W is more than 100 W', 'They use the same', 'The kettle: 30 kWh against the lamp’s 0.6 kWh'],
    'Kettle: 2 kW × 0.25 h = 0.5 kWh. Lamp: 0.1 kW × 6 h = 0.6 kWh. Energy depends on the time as well as the power.'),
];

const appliances = [['60 W lamp', 60], ['1000 W electric iron', 1000], ['2000 W electric kettle', 2000], ['500 W blender', 500], ['800 W microwave oven', 800], ['3000 W water heater', 3000], ['100 W television', 100]] as const;

// The smallest of the usual plug fuses that is above the working current.
export function fuseFor(watts: number, volts = MAINS): 3 | 5 | 13 {
  const i = watts / volts;
  return i < 3 ? 3 : i < 5 ? 5 : 13;
}

const safety: Maker[] = [
  (r) => {
    const [name, p] = pick(r, appliances);
    const right = fuseFor(p);
    const q = choice(r, `A ${name} is used on the ${MAINS} V mains. Fuses of 3 A, 5 A and 13 A are to hand. Which should be in its plug?`,
      `${right} A`, [3, 5, 13].filter((f) => f !== right).map((f) => `${f} A`),
      `I = P ÷ V = ${p} ÷ ${MAINS} = ${fmt(p / MAINS)} A. The fuse to fit is the smallest one above the working current: ${right} A.${right === 13 ? '' : ' A larger one would let a dangerous current flow for longer before melting.'}`);
    // The ratings are kept in order, as they would be on a shelf.
    const options = ['3 A', '5 A', '13 A'];
    return { ...q, options, answer: options.indexOf(`${right} A`) };
  },
  (r) => {
    const [name, p] = pick(r, appliances);
    return num(`What current does a ${name} take from the ${MAINS} V mains?`, 'A', p / MAINS, ['I = P ÷ V', `I = ${p} ÷ ${MAINS} = ${fmt(p / MAINS)} A`]);
  },
  (r) => {
    const [p, f] = pick(r, [[60, 5], [100, 13], [40, 3], [75, 5]] as const);
    const most = Math.floor((f * MAINS) / p);
    return num(`A lighting circuit on the ${MAINS} V mains is protected by a ${f} A fuse. What is the greatest number of ${p} W lamps that can be on at once without blowing it?`, 'lamps', most,
      [`Greatest power = I × V = ${f} × ${MAINS} = ${f * MAINS} W`, `Number of lamps = ${f * MAINS} ÷ ${p} = ${fmt((f * MAINS) / p)}`, `So ${most} lamps (a part of a lamp cannot be used, and one more would pass the rating).`]);
  },
  (r) => choice(r, 'In which wire are the fuse and the switch of an appliance placed?',
    'The live wire', ['The neutral wire', 'The earth wire', 'Any of the three'],
    'With the fuse blown or the switch off, the appliance must be cut off from the live wire, the one at high voltage. In the neutral, the appliance would be off but still live.'),
  (r) => {
    const [wire, colour] = pick(r, [['live', 'Brown'], ['neutral', 'Blue'], ['earth', 'Green and yellow stripes']] as const);
    return choice(r, `In the present colour code for the flex of an appliance, which colour is the ${wire} wire?`,
      colour, ['Brown', 'Blue', 'Green and yellow stripes', 'White'].filter((c) => c !== colour),
      'Live is brown, neutral is blue, earth is green and yellow. (The old code, still seen in old houses and books: live red, neutral black, earth green.)');
  },
  (r) => choice(r, 'To what is the earth wire of an electric iron connected inside the iron?',
    'Its metal case', ['Its heating element', 'Its fuse', 'Its switch'],
    'The earth wire joins the metal case to the ground, so that the case can never stay at a high voltage.'),
  (r) => choice(r, 'What does a fuse do when the current through it rises above its rating?',
    'Its wire melts and breaks the circuit', ['It lowers the voltage of the supply', 'It stores the extra current', 'It sends the extra current to earth'],
    'A fuse is a thin wire that heats up and melts when too much current passes, cutting the current off before the cable overheats.'),
  (r) => choice(r, 'A fault makes the live wire touch the metal case of an earthed kettle. What happens?',
    'A large current flows through the case and the earth wire to the ground, and the fuse blows',
    ['The case becomes live and stays live until someone touches it', 'The current goes back along the neutral wire as usual', 'Nothing, because the case is metal'],
    'The earth wire is a path of very low resistance, so a large current flows at once. It blows the fuse in the live wire, which cuts the kettle off from the supply.'),
  (r) => choice(r, 'A blown 5 A fuse is replaced with a piece of thick copper wire. Why is this dangerous?',
    'The thick wire will not melt when too much current flows, so the cable can overheat and start a fire',
    ['Copper does not conduct well enough', 'The thick wire will melt too soon', 'The appliance will get a higher voltage'],
    'Protection depends on the fuse being the weakest point. Thick wire carries a large current without melting, so nothing stops a fault current.'),
  (r) => choice(r, 'Why is it dangerous to run many appliances from one socket with adaptors?',
    'Their currents add up, and the total can be more than the cable can carry without overheating',
    ['Each appliance gets a smaller voltage', 'The appliances are then in series', 'The fuse gets a larger rating'],
    'Appliances on one socket are in parallel, so the cable to the socket carries the sum of their currents.'),
  (r) => choice(r, 'What is a short circuit?',
    'A path of very low resistance that lets a very large current bypass the appliance',
    ['A circuit made with short wires', 'A circuit in which the switch is open', 'A circuit with a very high resistance'],
    'For example, where damaged insulation lets the live and neutral wires touch. The large current heats the wires; the fuse or circuit breaker is there to cut it off.'),
  (r) => choice(r, 'Why should switches and plugs never be touched with wet hands?',
    'Water lowers the resistance of the skin, so a much larger current can pass through the body',
    ['Water raises the voltage of the mains', 'Water makes the fuse blow', 'Wet hands are slippery'],
    'Dry skin has a high resistance. Wet skin conducts far better, and the current through the body for the same voltage is far larger.'),
];

const pools: Record<LessonId, readonly Maker[]> = { basics, series, meters, ohm, energy, safety };

export const poolSize = (lesson: LessonId) => pools[lesson].length;

// A round of questions for a lesson: no kind of question twice.
export function round(lesson: LessonId, count: number, seed: number): Question[] {
  return shuffled(pools[lesson], seed).slice(0, count).map((m, i) => m(rng(seed * 31 + i * 7919 + 1)));
}

// Every question a lesson can ask, once each: for the tests.
export function everyKind(lesson: LessonId, seed: number): Question[] {
  return pools[lesson].map((m, i) => m(rng(seed * 31 + i * 7919 + 1)));
}

// A typed number: spaces, the thousands commas, a naira sign and a unit after it are allowed.
export function readTyped(typed: string): number | null {
  const t = typed.trim().replace(/^₦\s*/, '').replace(/[\s,](?=\d)/g, '').replace(/\s*[A-Za-zΩ₦]+\.?$/, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

export interface Marked { right: boolean; why: string }

// Mark an answer: a typed number (within 1.5%, so an answer rounded to two
// figures passes and a slip does not) or the option chosen.
export function mark(q: Question, given: string): Marked {
  if (q.kind === 'choice') {
    const right = given === String(q.answer);
    return { right, why: right ? '' : `The answer is: ${q.options[q.answer]}.` };
  }
  const x = readTyped(given);
  if (x === null) return { right: false, why: `“${given.trim()}” is not a number. The answer is ${showAnswer(q)}.` };
  const right = Math.abs(x - q.answer) <= Math.abs(q.answer) * 0.015 + 1e-9;
  return { right, why: right ? '' : `The answer is ${showAnswer(q)}.` };
}
