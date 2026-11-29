// Copied from web/src/electricity/circuit.test.ts; keep the two in step.
import {
  AMMETER_R, BULB_R, CELL_R, EMF, RESISTOR_R, VOLTMETER_R, FUSE_R,
  blewSays, breakBulb, brightness, edges, ends, make, place, placeName, readings, remove, renew, settle, showAmps, showVolts, solve, state, toggle, turn,
  type Board, type Spec,
} from '@/features/labs/electricity/circuit';

// Every current and p.d. here is checked against the sum done by hand,
// written out in the test. Wires and closed switches have no resistance.
const near = (got: number | undefined, want: number) => expect(Math.abs(got as number)).toBeCloseTo(want, 5);
const par = (...rs: number[]) => 1 / rs.reduce((sum, r) => sum + 1 / r, 0);

const loop: Spec[] = [['cell', 'v11'], ['switch', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']];

describe('the board', () => {
  it('has seventeen gaps between twelve terminals', () => {
    expect(edges).toHaveLength(17);
    expect(ends('h11')).toEqual([0, 1]);
    expect(ends('v11')).toEqual([0, 4]);
    expect(ends('h33')).toEqual([10, 11]);
    expect(ends('v24')).toEqual([7, 11]);
    expect(placeName('h12')).toBe('row 1, between columns 2 and 3');
    expect(placeName('v23')).toBe('column 3, between rows 2 and 3');
  });

  it('numbers parts by kind, refuses a taken gap, and has three cells only', () => {
    let b: Board = make([['bulb', 'h11'], ['bulb', 'h12']]);
    expect(b.map((p) => p.id)).toEqual(['bulb1', 'bulb2']);
    expect(place(b, 'wire', 'h11')).toEqual({ refused: expect.stringContaining('taken') });
    b = remove(b, 'bulb1');
    const again = place(b, 'bulb', 'h13');
    expect('id' in again && again.id).toBe('bulb1');
    const cells = make([['cell', 'v11'], ['cell', 'v21'], ['cell', 'h11']]);
    expect(place(cells, 'cell', 'h12')).toEqual({ refused: expect.stringContaining('only 3 cells') });
    expect(place(cells, 'wire', 'x99')).toEqual({ refused: expect.stringContaining('no such place') });
  });
});

describe('one cell and one bulb', () => {
  it('drives 1.5 / (0.5 + 7) = 0.20 A, with 1.40 V across the bulb', () => {
    const s = solve(make(loop));
    near(s.amps.bulb1, EMF / (CELL_R + BULB_R));
    near(s.amps.bulb1, 0.2);
    near(s.pd.bulb1, 1.4);
    // The same current everywhere in the loop: none is used up.
    for (const id of ['cell1', 'switch1', 'wire1', 'wire2', 'wire3']) near(s.amps[id], 0.2);
    // The cell's terminal p.d. is its e.m.f. less the lost volts: 1.5 − 0.2 × 0.5.
    near(s.pd.cell1, 1.4);
    expect(state(make(loop)).kind).toBe('on');
    expect(brightness(0.2).level).toBe('normal');
  });

  it('sends conventional current out of the + terminal, round, and in at the −', () => {
    // The cell's + is at the top of the left side; the bulb is on the right side. Current goes along the top
    // from left to right (first end to second: positive), down the bulb, and back along the bottom from right to left.
    const s = solve(make(loop));
    expect(s.amps.switch1).toBeGreaterThan(0);
    expect(s.amps.bulb1).toBeGreaterThan(0);
    expect(s.amps.wire3).toBeLessThan(0);
    // Inside the cell it goes from − (bottom) up to + (top): from the second end to the first.
    expect(s.amps.cell1).toBeLessThan(0);
    // Turn the cell round and every current is reversed.
    const t = solve(turn(make(loop), 'cell1'));
    near(t.amps.bulb1, 0.2);
    expect(t.amps.bulb1).toBeLessThan(0);
  });

  it('carries nothing unless the circuit is complete, and says why', () => {
    const open = toggle(make(loop), 'switch1');
    expect(solve(open).amps.bulb1).toBe(0);
    expect(state(open).kind).toBe('open');
    const gap = remove(make(loop), 'wire2');
    expect(solve(gap).amps.bulb1).toBe(0);
    expect(state(gap).kind).toBe('gap');
    expect(state(remove(make(loop), 'cell1')).kind).toBe('no-cell');
    expect(state(make([])).kind).toBe('empty');
    const broken = breakBulb(make(loop), 'bulb1');
    expect(state(broken)).toEqual({ kind: 'blown', says: expect.stringContaining('Bulb 1’s broken filament'.replace('’', "'")) });
    expect(state(renew(broken, 'bulb1')).kind).toBe('on');
    // A bulb joined to the cell by one end only is not in a circuit.
    expect(solve(make([['cell', 'v11'], ['wire', 'h11'], ['bulb', 'h12']])).amps.bulb1).toBe(0);
  });
});

describe('cells', () => {
  it('two the same way round give 3 / (1 + 7) = 0.375 A; one turned round, nothing', () => {
    const two: Spec[] = [['cell', 'v11'], ['switch', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['cell', 'h21']];
    const s = solve(make(two));
    near(s.amps.bulb1, 3 / 8);
    near(s.pd.bulb1, 2.625);
    expect(brightness(0.375).level).toBe('bright');
    const against = turn(make(two), 'cell2');
    near(solve(against).amps.bulb1, 0);
    expect(state(against).kind).toBe('opposed');
  });

  it('three on one bulb drive 4.5 / (1.5 + 7) = 0.53 A, which burns the filament out', () => {
    const three = make([['cell', 'v11'], ['cell', 'v21'], ['wire', 'h11'], ['bulb', 'v12'], ['wire', 'v22'], ['cell', 'h31']]);
    near(solve(three).amps.bulb1, 4.5 / 8.5);
    const { board, blew } = settle(three);
    expect(blew).toEqual([{ id: 'bulb1', kind: 'bulb', amps: expect.closeTo(4.5 / 8.5, 5) }]);
    expect(board.find((p) => p.id === 'bulb1')?.blown).toBe(true);
    expect(blewSays(blew[0]!, board)).toContain('filament has burnt out');
    expect(state(board).kind).toBe('blown');
  });

  it('a wire straight across a cell is a short circuit: 1.5 / 0.5 = 3 A', () => {
    const short = make([['cell', 'v11'], ['wire', 'h11'], ['wire', 'v12'], ['wire', 'h21']]);
    near(solve(short).amps.cell1, 3);
    expect(state(short).kind).toBe('short');
    // A wire across the bulb takes the current away from the bulb.
    const across = make([...loop, ['wire', 'h13'], ['wire', 'v14'], ['wire', 'h23']]);
    const s = solve(across);
    near(s.amps.cell1, 3);
    expect(Math.abs(s.amps.bulb1 as number)).toBeLessThan(1e-5);
    expect(state(across).kind).toBe('short');
  });
});

describe('bulbs in series and in parallel', () => {
  it('in series: the same current 1.5 / (0.5 + 14) in both, and the p.d. shared', () => {
    const b = make([['cell', 'v11'], ['bulb', 'h11'], ['bulb', 'v12'], ['wire', 'h21']]);
    const s = solve(b);
    const i = 1.5 / 14.5;
    near(s.amps.bulb1, i);
    near(s.amps.bulb2, i);
    near(s.pd.bulb1, 7 * i);
    near(s.pd.bulb2, 7 * i);
    // The two p.d.s add up to the cell's terminal p.d.
    near(s.pd.cell1, 14 * i);
    expect(brightness(i).level).toBe('dim');
    // One filament breaks: the other goes out.
    expect(solve(breakBulb(b, 'bulb1')).amps.bulb2).toBe(0);
  });

  it('in parallel: 1.5 / (0.5 + 3.5) = 0.375 A from the cell, half in each, the same p.d. across both', () => {
    const b = make([['cell', 'v11'], ['wire', 'h11'], ['bulb', 'v12'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']]);
    const s = solve(b);
    near(s.amps.cell1, 0.375);
    near(s.amps.bulb1, 0.1875);
    near(s.amps.bulb2, 0.1875);
    // The wires next to the cell carry both bulbs' current; the wires out to the second bulb carry one bulb's.
    near(s.amps.wire1, 0.375);
    near(s.amps.wire4, 0.375);
    near(s.amps.wire2, 0.1875);
    near(s.amps.wire3, 0.1875);
    near(s.pd.bulb1, 1.3125);
    near(s.pd.bulb2, 1.3125);
    expect(brightness(0.1875).level).toBe('normal');
    // One filament breaks: the other stays lit, a little brighter (the cell loses fewer volts inside itself).
    near(solve(breakBulb(b, 'bulb1')).amps.bulb2, 0.2);
  });

  it('a bulb in series with two in parallel: 3 / (1 + 7 + 3.5) A, divided equally', () => {
    const b = make([['cell', 'v11'], ['cell', 'v21'], ['bulb', 'h11'], ['bulb', 'v12'], ['wire', 'v22'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'v23'], ['wire', 'h32'], ['wire', 'h31']]);
    const s = solve(b);
    const i = 3 / 11.5;
    near(s.amps.bulb1, i);
    near(s.amps.bulb2, i / 2);
    near(s.amps.bulb3, i / 2);
    near(s.pd.bulb2, 3.5 * i);
  });
});

describe('the resistor', () => {
  it('in series with the bulb: 1.5 / (0.5 + 7 + 10) A', () => {
    const s = solve(make([['cell', 'v11'], ['switch', 'h11'], ['resistor', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']]));
    near(s.amps.bulb1, 1.5 / 17.5);
    near(s.pd.resistor1, 15 / 17.5);
    expect(brightness(1.5 / 17.5).level).toBe('dim');
  });

  it('with both meters, on one, two and three cells: V / I is the same each time', () => {
    const rest: Spec[] = [['switch', 'h11'], ['ammeter', 'h12'], ['resistor', 'v13'], ['wire', 'v23'], ['wire', 'h32'], ['wire', 'h13'], ['voltmeter', 'v14'], ['wire', 'h23']];
    const cells: Spec[][] = [
      [['cell', 'v11'], ['wire', 'v21'], ['wire', 'h31']],
      [['cell', 'v11'], ['cell', 'v21'], ['wire', 'h31']],
      [['cell', 'v11'], ['cell', 'v21'], ['cell', 'h31']],
    ];
    const load = par(RESISTOR_R, VOLTMETER_R);
    cells.forEach((c, k) => {
      const n = k + 1;
      const s = solve(make([...c, ...rest]));
      // n cells in series: n × 1.5 V and n × 0.5 Ω, driving the ammeter and the resistor with the voltmeter across it.
      const i = (n * EMF) / (n * CELL_R + AMMETER_R + load);
      near(s.amps.ammeter1, i);
      near(s.pd.voltmeter1, i * load);
      near(s.pd.resistor1, i * load);
      expect(Math.abs(s.pd.voltmeter1! / s.amps.ammeter1!)).toBeCloseTo(load, 5);
      expect(Math.abs(s.pd.resistor1! / s.amps.resistor1!)).toBeCloseTo(10, 5);
    });
    expect(showAmps(solve(make([...cells[0]!, ...rest])).amps.ammeter1!)).toBe('0.142 A');
    expect(showVolts(solve(make([...cells[0]!, ...rest])).pd.voltmeter1!)).toBe('1.42 V');
  });
});

describe('the meters', () => {
  it('an ammeter in series reads the current, a shade under 0.20 A for its own 0.05 Ω', () => {
    const b = make([['cell', 'v11'], ['switch', 'h11'], ['ammeter', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']]);
    const s = solve(b);
    near(s.amps.ammeter1, 1.5 / 7.55);
    near(s.amps.bulb1, 1.5 / 7.55);
    expect(readings(b)).toEqual([{ id: 'ammeter1', name: 'Ammeter 1', shows: '0.199 A' }, { id: 'bulb1', name: 'Bulb 1', shows: 'lit, normal brightness' }]);
    // Every wire in the loop carries the same current as the ammeter.
    for (const id of ['wire1', 'wire2', 'switch1']) near(s.amps[id], 1.5 / 7.55);
    expect(settle(b).blew).toEqual([]);
  });

  it('a voltmeter across the bulb reads its p.d. and takes almost no current', () => {
    const b = make([...loop, ['wire', 'h13'], ['voltmeter', 'v14'], ['wire', 'h23']]);
    const s = solve(b);
    const load = par(BULB_R, VOLTMETER_R);
    const i = 1.5 / (0.5 + load);
    near(s.pd.voltmeter1, i * load);
    near(s.amps.voltmeter1, (i * load) / VOLTMETER_R);
    expect(showVolts(s.pd.voltmeter1!)).toBe('1.40 V');
    expect(Math.abs(s.amps.voltmeter1!)).toBeLessThan(0.00015);
  });

  it('an ammeter across the bulb takes 1.5 / (0.5 + 7 ∥ 0.05) = 2.7 A and blows its fuse; the bulb then lights again', () => {
    const b = make([...loop, ['wire', 'h13'], ['ammeter', 'v14'], ['wire', 'h23']]);
    const shunt = par(BULB_R, AMMETER_R);
    const total = 1.5 / (0.5 + shunt);
    const s = solve(b);
    near(s.amps.ammeter1, (total * shunt) / AMMETER_R);
    expect(Math.abs(s.amps.ammeter1!)).toBeGreaterThan(2.7);
    // The bulb is bypassed: it has 0.019 A and is out.
    near(s.amps.bulb1, (total * shunt) / BULB_R);
    expect(brightness(Math.abs(s.amps.bulb1!)).level).toBe('out');
    const after = settle(b);
    expect(after.blew.map((x) => x.id)).toEqual(['ammeter1']);
    expect(blewSays(after.blew[0]!, after.board)).toContain("Ammeter 1's fuse has blown. 2.7 A");
    near(solve(after.board).amps.bulb1, 0.2);
    expect(readings(after.board).find((x) => x.id === 'ammeter1')?.shows).toBe('fuse blown, reads nothing');
    // A new fuse in the same place goes the same way.
    expect(settle(renew(after.board, 'ammeter1')).blew).toHaveLength(1);
  });

  it('a voltmeter in series reads nearly the e.m.f. and the bulb is out: 1.5 / (0.5 + 7 + 10 000) A', () => {
    const b = make([['cell', 'v11'], ['switch', 'h11'], ['voltmeter', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']]);
    const s = solve(b);
    const i = 1.5 / 10007.5;
    expect(Math.abs(s.amps.bulb1!)).toBeCloseTo(i, 9);
    near(s.pd.voltmeter1, i * VOLTMETER_R);
    expect(showVolts(s.pd.voltmeter1!)).toBe('1.50 V');
    expect(brightness(i).level).toBe('out');
    expect(state(b).kind).toBe('trickle');
    expect(settle(b).blew).toEqual([]);
  });

  it('a voltmeter across the cell reads the e.m.f. on open circuit and 1.40 V with 0.20 A drawn', () => {
    const b = make([['cell', 'v11'], ['wire', 'h11'], ['voltmeter', 'v12'], ['wire', 'h21'], ['switch', 'h12', 'open'], ['bulb', 'v13'], ['wire', 'h22']]);
    // Open: only the voltmeter's own current, 1.5 / 10 000.5 A.
    near(solve(b).pd.voltmeter1, (1.5 / 10000.5) * 10000);
    expect(showVolts(solve(b).pd.voltmeter1!)).toBe('1.50 V');
    const closed = solve(toggle(b, 'switch1'));
    const load = par(BULB_R, VOLTMETER_R);
    near(closed.pd.voltmeter1, (1.5 / (0.5 + load)) * load);
    expect(showVolts(closed.pd.voltmeter1!)).toBe('1.40 V');
  });
});

describe('the fuse', () => {
  const fused: Spec[] = [['cell', 'v11'], ['fuse', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21'], ['wire', 'h13'], ['wire', 'h23']];

  it('carries the working current, 1.5 / (0.5 + 0.05 + 7) A', () => {
    const b = make(fused);
    near(solve(b).amps.fuse1, 1.5 / (CELL_R + FUSE_R + BULB_R));
    expect(settle(b).blew).toEqual([]);
  });

  it('melts when a short circuit drives 1.5 / 0.55 = 2.7 A, and the circuit is dead', () => {
    const b = make([...fused, ['wire', 'v14']]);
    near(solve(b).amps.fuse1, 1.5 / 0.55);
    const after = settle(b);
    expect(after.blew).toEqual([{ id: 'fuse1', kind: 'fuse', amps: expect.closeTo(1.5 / 0.55, 4) }]);
    expect(blewSays(after.blew[0]!, after.board)).toContain('above its 1 A rating');
    expect(solve(after.board).amps.cell1).toBe(0);
    expect(state(after.board).kind).toBe('blown');
    // With the short taken away and a new fuse, it works again.
    const mended = renew(remove(after.board, 'wire6'), 'fuse1');
    expect(settle(mended).blew).toEqual([]);
    expect(state(mended).kind).toBe('on');
  });
});
