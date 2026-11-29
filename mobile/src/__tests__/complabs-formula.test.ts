// Ported from web/src/prep/formula.test.ts (the same cases against the app's copy of the sheet engine).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ErrDiv0, ErrNum, ErrRef, ErrSyntax, Sheet, SheetBudget, formulaRefers, roundExcel, shiftFormula, shown, wildMatch, type SheetValue } from '@/features/labs/computer/sheets/formula';

// The same table the Go evaluator is tested against: each formula's value
// as LibreOffice Calc worked it out (internal/qbank/testdata/formulas.py).
interface Case { formula: string; number?: number; text?: string; bool?: boolean; error?: string }
const table = JSON.parse(readFileSync(resolve(__dirname, '../../../internal/qbank/testdata/formulas.json'), 'utf8')) as {
  grid: Record<string, string>; cases: Case[];
};

function expectValue(c: Case, got: SheetValue) {
  if (c.number !== undefined) {
    expect(got.kind).toBe('number');
    if (got.kind === 'number') expect(Math.abs(got.num - c.number)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(c.number)));
  } else if (c.text !== undefined) {
    expect(got).toEqual({ kind: 'text', text: c.text });
  } else if (c.bool !== undefined) {
    expect(got).toEqual({ kind: 'bool', bool: c.bool });
  } else {
    expect(got).toEqual({ kind: 'error', code: c.error });
  }
}

describe('formulas, as a spreadsheet works them out', () => {
  it('gives what LibreOffice Calc gives for every formula in the table', () => {
    expect(table.cases.length).toBeGreaterThan(100);
    for (const c of table.cases) expectValue(c, new Sheet(12, 20, table.grid, { L20: c.formula }).value('L20'));
  });

  it('does as Excel does where Calc differs', () => {
    const grid = { A1: 'TRUE', A2: '5', A3: "'7", B1: 'x' };
    const cases: Case[] = [
      { formula: '=0^0', error: ErrNum },
      { formula: '=0^-1', error: ErrDiv0 },
      { formula: '=SUM("5",TRUE,1)', number: 7 },
      { formula: '=SUM(A1:A3)', number: 5 },
      { formula: '=COUNT(A1:A3)', number: 1 },
      { formula: '=TRUE&""', text: 'TRUE' },
      { formula: '="z"<TRUE', bool: true },
      { formula: '=VLOOKUP(1,A1:B3,3,FALSE)', error: ErrRef },
    ];
    for (const c of cases) expectValue(c, new Sheet(12, 20, grid, { L20: c.formula }).value('L20'));
  });

  it('keeps to the grid, catches circles and unreadable formulas', () => {
    const s = new Sheet(3, 3, { A1: '=B1+1', B1: '=A1', A2: '=D1', A3: '=SUM(A1:D9)', B2: '=1+', B3: '=SUM(1,2', C1: "'0123", C2: ' 12.5 ', C3: '=C1&""' });
    const got = Object.fromEntries(['A1', 'B1', 'A2', 'A3', 'B2', 'B3', 'C1', 'C2', 'C3'].map((n) => [n, shown(s.value(n))]));
    expect(got).toEqual({ A1: ErrRef, B1: ErrRef, A2: ErrRef, A3: ErrRef, B2: ErrSyntax, B3: ErrSyntax, C1: '0123', C2: '12.5', C3: '0123' });
    expect(s.value('C2').kind).toBe('number');
  });

  it('given cells win over what is typed on them', () => {
    const s = new Sheet(2, 2, { A1: '999', B1: '=A1*2' }, { A1: '4' });
    expect(shown(s.value('B1'))).toBe('8');
  });

  it('rounds half away from zero, as Excel does', () => {
    expect([roundExcel(2.675, 2), roundExcel(-2.5, 0), roundExcel(1.005, 2), roundExcel(1234.567, -2), roundExcel(-1.45, 1)]).toEqual([2.68, -3, 1.01, 1200, -1.5]);
  });

  it('tells a formula that refers to cells from a value with = in front', () => {
    expect(['=B2*C2', '=SUM($D$2:$D$9)', '=316', '=2*3', '316', '=IF(1>0,"A","B")', '=1+'].map(formulaRefers))
      .toEqual([true, true, false, false, false, false, false]);
  });
});

describe('copying a formula down or across', () => {
  it('moves relative references and keeps the anchored ones', () => {
    expect(shiftFormula('=B2*C2', 1, 0)).toBe('=B3*C3');
    expect(shiftFormula('=ROUND(D2/$D$10*100,1)', 3, 0)).toBe('=ROUND(D5/$D$10*100,1)');
    expect(shiftFormula('=B$1+$A2', 2, 1)).toBe('=C$1+$A4');
    expect(shiftFormula('=SUM(B2:B9)', 0, 1)).toBe('=SUM(C2:C9)');
    expect(shiftFormula('=VLOOKUP(A2,$G$2:$I$6,2,FALSE)', 5, 0)).toBe('=VLOOKUP(A7,$G$2:$I$6,2,FALSE)');
  });

  it('leaves text, functions and values alone', () => {
    expect(shiftFormula('=IF(C2>=50,"B2 pass","fail")', 1, 0)).toBe('=IF(C3>=50,"B2 pass","fail")');
    expect(shiftFormula('=LOG10(A1)', 1, 0)).toBe('=LOG10(A2)');
    expect(shiftFormula('250', 1, 0)).toBe('250');
  });

  it('gives #REF! for a reference moved off the top or the left', () => {
    expect(shiftFormula('=A2+B3', -2, 0)).toBe('=#REF!+B1');
  });
});

// The limits on what a sheet may ask for, from the table the marker is
// tested against too (internal/qbank/testdata/formula_limits.py), and the
// website's copy: the same values and the same count of work spent, so a
// sheet the app shows is one the marker accepts.
interface LimitSheet {
  name: string; cols: number; rows: number; cells: Record<string, string>; order: string[];
  shows?: Record<string, string>; lengths?: Record<string, number>; spent?: number;
}
const limits = JSON.parse(readFileSync(resolve(__dirname, '../../../internal/qbank/testdata/formula_limits.json'), 'utf8')) as {
  budget: number; sheets: LimitSheet[];
};

describe('what a sheet may ask for', () => {
  it('has the marker\'s budget', () => {
    expect(SheetBudget).toBe(limits.budget);
  });

  for (const c of limits.sheets) {
    it(c.name, () => {
      const started = Date.now();
      const s = new Sheet(c.cols, c.rows, c.cells);
      for (const n of c.order) s.value(n);
      if (c.spent !== undefined) expect(s.spent).toBe(c.spent);
      for (const [n, want] of Object.entries(c.shows ?? {})) expect(`${n}: ${shown(s.value(n)).slice(0, 40)}`).toBe(`${n}: ${want}`);
      for (const [n, want] of Object.entries(c.lengths ?? {})) expect(`${n}: ${shown(s.value(n)).length}`).toBe(`${n}: ${want}`);
      // Each of these once took minutes, or all the memory there was.
      expect(Date.now() - started).toBeLessThan(5000);
    });
  }

  it('costs the same whatever order the cells are asked for', () => {
    for (const c of limits.sheets) {
      if (c.spent === undefined) continue;
      const s = new Sheet(c.cols, c.rows, c.cells);
      for (const n of [...c.order].reverse()) s.value(n);
      expect(`${c.name}: ${s.spent}`).toBe(`${c.name}: ${c.spent}`);
    }
  });

  it('shows #LIMIT!, and does not throw, for a chain deeper than the stack', () => {
    const cells: Record<string, string> = { A1: '1' };
    for (let r = 2; r <= 400; r++) cells[`A${r}`] = `=${'-'.repeat(60)}A${r - 1}${'+0'.repeat(60)}`;
    const s = new Sheet(1, 400, cells);
    expect(shown(s.value('A400'))).toBe('#LIMIT!');
    expect(shown(s.value('A1'))).toBe('#LIMIT!');
  });

  it('gives a wildcard match up at its limit', () => {
    const got = wildMatch(Array.from('*' + 'a'.repeat(2500) + 'b'), Array.from('a'.repeat(5000)), 1000);
    expect(got).toEqual({ matched: false, steps: 1001 });
  });
});
