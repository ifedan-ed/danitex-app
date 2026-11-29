// Copied from web/src/electricity/questions.test.ts; keep the two in step.
import { lessons } from '@/features/labs/electricity/lessons';
import { everyKind, fmt, fuseFor, mark, poolSize, readTyped, round, showAnswer, type NumberQuestion } from '@/features/labs/electricity/questions';

const seeds = Array.from({ length: 40 }, (_, i) => i + 1);

describe.each(lessons.map((l) => l.id))('the questions of %s', (lesson) => {
  it('every kind, for forty seeds, has a sound answer, working that reaches it, and is marked right and wrong correctly', () => {
    for (const seed of seeds) {
      for (const q of everyKind(lesson, seed)) {
        expect(q.ask.length).toBeGreaterThan(20);
        expect(q.working.length).toBeGreaterThan(0);
        expect(q.ask + q.working.join(' ')).not.toMatch(/undefined|NaN|Infinity/);
        if (q.kind === 'number') {
          expect(Number.isFinite(q.answer) && q.answer > 0).toBe(true);
          // The last line of working that carries a figure ends at the answer.
          expect(q.working.join(' ')).toContain(fmt(q.answer));
          expect(mark(q, fmt(q.answer).replace(/,/g, '')).right).toBe(true);
          expect(mark(q, showAnswer(q)).right).toBe(true);
          expect(mark(q, String(q.answer * 1.1)).right).toBe(false);
          expect(mark(q, String(q.answer * 0.9)).right).toBe(false);
          expect(mark(q, String(q.answer * 10)).right).toBe(false);
          expect(mark(q, 'many')).toEqual({ right: false, why: expect.stringContaining('is not a number') });
        } else {
          expect(q.options.length).toBeGreaterThanOrEqual(3);
          expect(new Set(q.options).size).toBe(q.options.length);
          expect(q.options[q.answer]).toBeDefined();
          q.options.forEach((_, i) => expect(mark(q, String(i)).right).toBe(i === q.answer));
          expect(mark(q, String((q.answer + 1) % q.options.length)).why).toContain(q.options[q.answer]);
        }
      }
    }
  });

  it('a round has no kind of question twice and is the same for the same seed', () => {
    const count = Math.min(8, poolSize(lesson));
    expect(poolSize(lesson)).toBeGreaterThanOrEqual(8);
    for (const seed of seeds) {
      const a = round(lesson, count, seed);
      expect(a).toHaveLength(count);
      expect(new Set(a.map((q) => q.ask)).size).toBe(count);
      expect(round(lesson, count, seed)).toEqual(a);
    }
    expect(round(lesson, 6, 1).map((q) => q.ask)).not.toEqual(round(lesson, 6, 2).map((q) => q.ask));
  });
});

describe('the sums, against ones done by hand', () => {
  const numbers = (lesson: Parameters<typeof everyKind>[0]) => seeds.flatMap((s) => everyKind(lesson, s)).filter((q): q is NumberQuestion => q.kind === 'number');
  const find = (lesson: Parameters<typeof everyKind>[0], ask: string | RegExp) => {
    const q = numbers(lesson).find((x) => (typeof ask === 'string' ? x.ask.includes(ask) : ask.test(x.ask)));
    expect(q).toBeDefined();
    return q as NumberQuestion;
  };

  it('charge, current, p.d. and resistance', () => {
    expect(find('basics', /A current of 2 A flows for 30 s/).answer).toBe(60);
    expect(find('basics', /A current of 0.5 A flows through a lamp for 2 minutes/).answer).toBe(60);
    expect(find('basics', '120 C of charge passes a point in a wire in 60 s').answer).toBe(2);
    expect(find('basics', '12 J of energy is given up when 4 C').answer).toBe(3);
    expect(find('basics', 'p.d. across a bulb is 3 V and the current through it is 0.2 A').answer).toBeCloseTo(15);
  });

  it('series and parallel', () => {
    expect(find('series', 'Resistors of 6 Ω and 3 Ω are connected in parallel').answer).toBeCloseTo(2);
    expect(find('series', 'Resistors of 4 Ω and 12 Ω are connected in parallel').answer).toBeCloseTo(3);
    expect(find('series', /12 V battery .* 2 Ω and a 4 Ω resistor in series. What current/).answer).toBeCloseTo(2);
    expect(find('series', /6 V battery .* 4 Ω and a 8 Ω resistor in series. What is the p.d. across the 8 Ω/).answer).toBeCloseTo(4);
    expect(find('series', /6 Ω and a 3 Ω resistor are connected in parallel across a 12 V .* What current does the battery supply/).answer).toBeCloseTo(6);
  });

  it('internal resistance', () => {
    expect(find('meters', 'e.m.f. 12 V and internal resistance 0.5 Ω drives a current of 4 A').answer).toBeCloseTo(10);
    expect(find('meters', 'reads 6 V when no current is drawn and 5 V when the battery drives 0.5 A').answer).toBeCloseTo(2);
    expect(find('meters', 'e.m.f. 12 V and internal resistance 1 Ω is connected to a 5 Ω resistor').answer).toBeCloseTo(2);
  });

  it('Ohm’s law', () => {
    expect(find('ohm', 'A p.d. of 6 V drives a current of 20 mA').answer).toBeCloseTo(300);
    expect(find('ohm', 'A p.d. of 2 V drives 0.4 A').answer).toBeCloseTo(1);
    expect(find('ohm', 'A p.d. of 240 V is applied across a 60 Ω resistor').answer).toBeCloseTo(4);
  });

  it('power, energy and cost', () => {
    expect(find('energy', 'takes a current of 0.25 A from a 240 V supply').answer).toBeCloseTo(60);
    expect(find('energy', 'A 960 Ω resistor is connected across a 240 V supply').answer).toBeCloseTo(60);
    expect(find('energy', 'does a 60 W appliance use in 5 minutes').answer).toBe(18000);
    expect(find('energy', 'does a 2000 W appliance use in 0.5 hours').answer).toBeCloseTo(1);
    // 1.5 kW × 2 h × 30 days = 90 kWh.
    const kettle = find('energy', 'A 1500 W electric kettle is used for 2 hours every day');
    const tariff = Number(/₦(\d+) per kWh/.exec(kettle.ask)?.[1]);
    expect(kettle.answer).toBeCloseTo(90 * tariff);
    const meter = find('energy', 'A meter read 4520 kWh');
    expect(meter.answer).toBeCloseTo(160 * Number(/₦(\d+) per kWh/.exec(meter.ask)?.[1]));
    expect(find('energy', 'marked 240 V, 1000 W').answer).toBeCloseTo(4.1667, 3);
  });

  it('fuses', () => {
    expect([60, 500, 800, 1000, 2000, 3000].map((w) => fuseFor(w))).toEqual([3, 3, 5, 5, 13, 13]);
    expect(find('safety', 'protected by a 5 A fuse. What is the greatest number of 60 W lamps').answer).toBe(20);
    expect(find('safety', 'protected by a 13 A fuse. What is the greatest number of 100 W lamps').answer).toBe(31);
    for (const s of seeds) {
      const q = everyKind('safety', s)[0]!;
      if (q.kind !== 'choice') throw new Error('the fuse question is a choice');
      expect(q.options).toEqual(['3 A', '5 A', '13 A']);
      const watts = Number(/A (\d+) W/.exec(q.ask)?.[1]);
      expect(q.options[q.answer]).toBe(`${fuseFor(watts)} A`);
    }
  });
});

describe('a typed answer', () => {
  it('is read with its unit, commas and naira sign', () => {
    expect(readTyped(' 0.20 A ')).toBe(0.2);
    expect(readTyped('.5')).toBe(0.5);
    expect(readTyped('1,050')).toBe(1050);
    expect(readTyped('₦6,300')).toBe(6300);
    expect(readTyped('18 000 J')).toBe(18000);
    expect(readTyped('15 Ω')).toBe(15);
    expect(readTyped('1.5 kWh')).toBe(1.5);
    expect(readTyped('')).toBeNull();
    expect(readTyped('two')).toBeNull();
    expect(readTyped('1.2.3')).toBeNull();
  });

  it('passes when rounded sensibly, and not when out by a slip', () => {
    const q: NumberQuestion = { kind: 'number', ask: '', unit: 'A', answer: 1 / 3, working: [] };
    expect(mark(q, '0.33').right).toBe(true);
    expect(mark(q, '0.333').right).toBe(true);
    expect(mark(q, '0.3').right).toBe(false);
    expect(mark({ ...q, answer: 60 }, '59').right).toBe(false);
    expect(mark({ ...q, answer: 60 }, '60.0').why).toBe('');
    expect(showAnswer({ ...q, unit: '₦', answer: 6300 })).toBe('₦6,300');
    expect(fmt(4.1666)).toBe('4.17');
    expect(fmt(0.5)).toBe('0.5');
  });
});
