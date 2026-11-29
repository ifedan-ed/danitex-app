// Ported from web/src/complabs/bases/bases.test.ts (the same cases against the app's copy of the logic).
import { addBinary, ask, convertQuestion, addQuestion, divisionSteps, fromBase, groupBits, mark, placeTerms, round, spreadDigits, tidy, toBase, working, conversions, type Base } from '@/features/labs/computer/bases/bases';

describe('number bases', () => {
  it('writes a number in each base', () => {
    expect(toBase(45, 2)).toBe('101101');
    expect(toBase(45, 8)).toBe('55');
    expect(toBase(255, 16)).toBe('FF');
    expect(toBase(0, 2)).toBe('0');
  });

  it('reads a numeral, refusing a digit the base does not have', () => {
    expect(fromBase('101101', 2)).toBe(45);
    expect(fromBase(' 2f ', 16)).toBe(47);
    expect(fromBase('777', 8)).toBe(511);
    expect(fromBase('128', 8)).toBeNull();
    expect(fromBase('102', 2)).toBeNull();
    expect(fromBase('', 10)).toBeNull();
    expect(tidy('0010 1101')).toBe('101101');
    expect(tidy('000')).toBe('0');
  });

  it('agrees with itself for every number up to 300 in every base', () => {
    for (let n = 0; n <= 300; n++) {
      for (const base of [2, 8, 10, 16] as Base[]) expect(fromBase(toBase(n, base), base)).toBe(n);
    }
  });

  it('divides repeatedly, the remainders read upward being the answer', () => {
    // 45 ÷ 2 = 22 r 1; 22 ÷ 2 = 11 r 0; 11 ÷ 2 = 5 r 1; 5 ÷ 2 = 2 r 1; 2 ÷ 2 = 1 r 0; 1 ÷ 2 = 0 r 1.
    expect(divisionSteps(45, 2).map((s) => [s.dividend, s.quotient, s.remainder])).toEqual([[45, 22, 1], [22, 11, 0], [11, 5, 1], [5, 2, 1], [2, 1, 0], [1, 0, 1]]);
    // 254 ÷ 16 = 15 r 14 (E); 15 ÷ 16 = 0 r 15 (F).
    expect(divisionSteps(254, 16).map((s) => s.digit)).toEqual(['E', 'F']);
    for (let n = 0; n <= 300; n++) {
      for (const base of [2, 8, 16] as Base[]) {
        expect(divisionSteps(n, base).map((s) => s.digit).reverse().join('')).toBe(toBase(n, base));
      }
    }
  });

  it('expands by place value', () => {
    const terms = placeTerms('2F', 16);
    expect(terms).toEqual([
      { digit: '2', value: 2, power: 1, weight: 16, product: 32 },
      { digit: 'F', value: 15, power: 0, weight: 1, product: 15 },
    ]);
    expect(placeTerms('1101', 2).reduce((n, t) => n + t.product, 0)).toBe(13);
  });

  it('groups bits in threes for octal and fours for hexadecimal, from the right', () => {
    expect(groupBits('101101', 4)).toEqual([{ bits: '0010', digit: '2' }, { bits: '1101', digit: 'D' }]);
    expect(groupBits('1011101', 3)).toEqual([{ bits: '001', digit: '1' }, { bits: '011', digit: '3' }, { bits: '101', digit: '5' }]);
    expect(spreadDigits('2D', 16)).toEqual([{ digit: '2', bits: '0010' }, { digit: 'D', bits: '1101' }]);
    expect(spreadDigits('17', 8).map((g) => g.bits).join('')).toBe('001111');
  });

  it('adds in binary with the carries', () => {
    // 1011 + 0110 = 10001 (11 + 6 = 17).
    const sum = addBinary('1011', '110');
    expect(sum.result).toBe('10001');
    expect(sum.columns.map((c) => c.carryOut)).toEqual([1, 1, 1, 0]);
    expect(sum.columns.map((c) => c.sum)).toEqual([0, 0, 0, 1]);
    for (let a = 0; a < 40; a++) for (let b = 0; b < 40; b++) expect(addBinary(toBase(a, 2), toBase(b, 2)).result).toBe(toBase(a + b, 2));
  });

  it('marks an answer by its numeral, forgiving spaces, case and leading zeros', () => {
    const q = convertQuestion(45, 10, 16);
    expect(q).toEqual({ kind: 'convert', from: 10, to: 16, given: '45', answer: '2D' });
    expect(mark(q, ' 2d ')).toEqual({ right: true });
    expect(mark(q, '02D')).toEqual({ right: true });
    expect(mark(q, '2E')).toEqual({ right: false, why: 'The answer is 2D.' });
    expect(mark(q, '2G')).toEqual({ right: false, why: 'That is not a hexadecimal number: base 16 uses only the digits 0 to 9 and A to F.' });
    expect(mark(convertQuestion(45, 10, 2), '101102')).toEqual({ right: false, why: 'That is not a binary number: base 2 uses only the digits 0 to 1.' });
    expect(mark(q, '')).toEqual({ right: false, why: 'No answer was given.' });
    expect(mark(addQuestion(11, 6), '1 0001')).toEqual({ right: true });
  });

  it('asks in words', () => {
    expect(ask(convertQuestion(45, 10, 2))).toBe('Convert 45 in decimal (base 10) to binary (base 2).');
    expect(ask(addQuestion(11, 6))).toBe('Add the binary numbers 1011 and 110. Give the answer in binary.');
  });

  it('has working for every kind of question, ending in the answer', () => {
    for (const [from, to] of conversions) {
      const q = convertQuestion(173, from, to);
      const w = working(q);
      expect(w.answer).toBe(toBase(173, to));
      if (w.method === 'division') expect(w.steps.map((s) => s.digit).reverse().join('')).toBe(w.answer);
      if (w.method === 'places') expect(String(w.terms.reduce((n, t) => n + t.product, 0))).toBe(w.answer);
      if (w.method === 'group') expect(w.groups.map((g) => g.digit).join('')).toBe(w.answer);
      if (w.method === 'spread') expect(tidy(w.groups.map((g) => g.bits).join(''))).toBe(w.answer);
    }
    expect(working(addQuestion(11, 6)).method).toBe('add');
  });

  it('deals a round with every kind of question, the same for the same seed, none repeated', () => {
    const a = round(11, 4);
    expect(a).toEqual(round(11, 4));
    expect(a).not.toEqual(round(11, 5));
    expect(a.filter((q) => q.kind === 'add')).toHaveLength(1);
    const pairs = new Set(a.flatMap((q) => (q.kind === 'convert' ? [`${q.from}>${q.to}`] : [])));
    expect(pairs.size).toBe(10);
    expect(new Set(a.map((q) => JSON.stringify(q))).size).toBe(11);
    for (const q of a) expect(mark(q, q.answer)).toEqual({ right: true });
  });
});
