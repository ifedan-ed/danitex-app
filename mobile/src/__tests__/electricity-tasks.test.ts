// Copied from web/src/electricity/tasks.test.ts; keep the two in step.
import { breakBulb, make, settle, state, toggle, type Spec } from '@/features/labs/electricity/circuit';
import { boards, check, inSeries, litBulbs, measuresCurrent, measuresPd, onOwnBranches, switchFor, tasks, type Task } from '@/features/labs/electricity/tasks';

const all: Task[] = Object.values(tasks).flatMap((t) => [...t.practice, ...t.check]);
const byId = (id: string) => all.find((t) => t.id === id) as Task;
const built = (specs: readonly Spec[]) => settle(make(specs)).board;

describe('the jobs on the board', () => {
  it.each(all.map((t) => [t.id, t] as const))('%s is not done at the start, and is done by a correct circuit with nothing blown', (_, task) => {
    expect(check(task, task.start).done).toBe(false);
    expect(settle(task.start).blew).toEqual([]);
    const after = settle(make(task.solution));
    expect(after.blew).toEqual([]);
    expect(check(task, after.board).conditions.filter((c) => !c.met)).toEqual([]);
    // Only parts from the tray, or already on the board, are needed.
    const start = new Set(task.start.map((p) => `${p.kind}@${p.edge}`));
    for (const p of after.board) expect(start.has(`${p.kind}@${p.edge}`) || task.tray.includes(p.kind)).toBe(true);
  });

  it('has a practice job or more wherever there is a check', () => {
    for (const set of Object.values(tasks)) if (set.check.length > 0) expect(set.practice.length).toBeGreaterThan(0);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  });

  const series: Spec[] = [['cell', 'v11'], ['bulb', 'h11'], ['bulb', 'v12'], ['wire', 'h21']];
  const parallel: Spec[] = [['cell', 'v11'], ['wire', 'h11'], ['bulb', 'v12'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']];

  it('tells series from parallel by what the circuit does', () => {
    expect(inSeries(built(series), 'bulb1', 'bulb2')).toBe(true);
    expect(onOwnBranches(built(series), 'bulb1', 'bulb2')).toBe(false);
    expect(inSeries(built(parallel), 'bulb1', 'bulb2')).toBe(false);
    expect(onOwnBranches(built(parallel), 'bulb1', 'bulb2')).toBe(true);
    expect(check(byId('series'), built(parallel)).done).toBe(false);
    expect(check(byId('parallel'), built(series)).done).toBe(false);
    // The same circuits drawn in other gaps of the board pass as well.
    expect(check(byId('series'), built([['cell', 'h31'], ['bulb', 'v21'], ['bulb', 'h21'], ['wire', 'v22']])).done).toBe(true);
    expect(check(byId('parallel'), built([['cell', 'h11'], ['wire', 'v11'], ['wire', 'v12'], ['bulb', 'h21'], ['wire', 'v21'], ['wire', 'v22'], ['bulb', 'h31']])).done).toBe(true);
  });

  it('wants the bulb lit: an open switch, a broken filament or a cell turned round is not done', () => {
    const light = byId('light');
    const done = built(light.solution);
    expect(check(light, toggle(done, 'switch1')).done).toBe(false);
    expect(check(light, breakBulb(done, 'bulb1')).done).toBe(false);
    // A lit bulb with no switch in its path does not pass either.
    expect(check(light, built([['cell', 'v11'], ['wire', 'h11'], ['bulb', 'v12'], ['wire', 'h21'], ['switch', 'h12']])).done).toBe(false);
    const two = byId('two-cells');
    expect(check(two, built([['cell', 'v11'], ['switch', 'h11'], ['cell', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']])).done).toBe(false);
    expect(state(built([['cell', 'v11'], ['switch', 'h11'], ['cell', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']])).kind).toBe('opposed');
  });

  it('a resistor beside the loop, or across the bulb, is not in the path', () => {
    const task = byId('resistor');
    expect(check(task, built([['cell', 'v11'], ['switch', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21'], ['resistor', 'h13']])).done).toBe(false);
    expect(check(task, built([['cell', 'v11'], ['switch', 'h11'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21'], ['wire', 'h13'], ['resistor', 'v14'], ['wire', 'h23']])).done).toBe(false);
  });

  it('a switch belongs to a bulb only when it is in that bulb’s own branch', () => {
    const own = byId('own-switches');
    // One switch in a rail turns off both: not a switch each.
    const rail = built([['cell', 'v11'], ['wire', 'v21'], ['switch', 'h11'], ['wire', 'h12'], ['wire', 'h31'], ['wire', 'h32'], ['bulb', 'v12'], ['wire', 'v22'], ['bulb', 'v13'], ['wire', 'v23']]);
    expect(check(own, rail).done).toBe(false);
    expect(switchFor(rail, ['bulb1', 'bulb2'])?.id).toBe('switch1');
    expect(switchFor(rail, ['bulb1'])).toBeUndefined();
    const each = built(own.solution);
    expect(switchFor(each, ['bulb1'])?.id).toBe('switch1');
    expect(switchFor(each, ['bulb2'])?.id).toBe('switch2');
    expect(switchFor(each, ['bulb1', 'bulb2'])).toBeUndefined();
    // And the mastery check wants the opposite: one switch for both.
    expect(check(byId('check-series'), each).done).toBe(false);
  });

  it('an ammeter measures a part’s current only in series with it; across it, the fuse goes', () => {
    const task = byId('current');
    const across = settle(make([...task.solution.filter((p) => p[0] !== 'ammeter'), ['wire', 'h12'], ['wire', 'h13'], ['ammeter', 'v14'], ['wire', 'h23']]));
    expect(across.blew.map((b) => b.id)).toEqual(['ammeter1']);
    expect(check(task, across.board).conditions.map((c) => c.met)).toEqual([false, true, false]);
    // In a parallel circuit, an ammeter by the cell reads the total, not one bulb's current.
    const total = built([['cell', 'v11'], ['ammeter', 'h11'], ['bulb', 'v12'], ['ammeter', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']]);
    expect(measuresCurrent(total, 'ammeter1', 'bulb1')).toBe(false);
    expect(measuresCurrent(total, 'ammeter2', 'bulb2')).toBe(true);
    expect(measuresCurrent(total, 'ammeter2', 'bulb1')).toBe(false);
  });

  it('a voltmeter measures a part’s p.d. only when joined to that part’s two ends', () => {
    const task = byId('check-meters');
    const start = task.solution.filter((p) => p[0] !== 'voltmeter' && p[1] !== 'h23' && p[1] !== 'h33');
    // Across bulb 1 instead (the same reading, since the bulbs are alike, but the wrong bulb).
    const wrongBulb = built([...start, ['wire', 'h13'], ['wire', 'h23'], ['voltmeter', 'v14']]);
    expect(measuresPd(wrongBulb, 'voltmeter1', 'bulb1')).toBe(true);
    expect(measuresPd(wrongBulb, 'voltmeter1', 'bulb2')).toBe(false);
    expect(check(task, wrongBulb).done).toBe(false);
    // Across both bulbs.
    const both = built([...start, ['wire', 'h13'], ['wire', 'h33'], ['voltmeter', 'v14'], ['wire', 'v24']]);
    expect(measuresPd(both, 'voltmeter1', 'bulb2')).toBe(false);
    // In series, in place of a wire: the bulbs go out and it measures nothing of theirs.
    const inLine = built([['cell', 'v11'], ['cell', 'v21'], ['switch', 'h11'], ['voltmeter', 'h12'], ['bulb', 'v13'], ['bulb', 'v23'], ['wire', 'h32'], ['wire', 'h31']]);
    expect(litBulbs(inLine)).toEqual([]);
    expect(measuresPd(inLine, 'voltmeter1', 'bulb2')).toBe(false);
    expect(state(inLine).kind).toBe('trickle');
  });

  it('a fuse in one lamp’s branch does not protect the whole circuit', () => {
    const task = byId('fuse');
    expect(check(task, built([['cell', 'v11'], ['wire', 'h11'], ['bulb', 'v12'], ['fuse', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['wire', 'h21']])).done).toBe(false);
    expect(check(task, built([['cell', 'v11'], ['wire', 'h11'], ['bulb', 'v12'], ['wire', 'h12'], ['bulb', 'v13'], ['wire', 'h22'], ['fuse', 'h21']])).done).toBe(true);
  });
});

describe('the boards the lessons show', () => {
  it('are what the lessons say they are', () => {
    expect(state(boards.openLoop).kind).toBe('open');
    for (const name of ['loop', 'loopWithLeads', 'series', 'parallel', 'house', 'ammeterLoop', 'meteredResistor', 'meteredBulb', 'fused'] as const) {
      expect(state(boards[name]).kind).toBe('on');
      expect(settle(boards[name]).blew).toEqual([]);
    }
    expect(inSeries(boards.series, 'bulb1', 'bulb2')).toBe(true);
    expect(measuresCurrent(boards.series, 'ammeter1', 'bulb1') && measuresCurrent(boards.series, 'ammeter2', 'bulb2')).toBe(true);
    expect(onOwnBranches(boards.parallel, 'bulb1', 'bulb2')).toBe(true);
    expect(measuresCurrent(boards.parallel, 'ammeter2', 'bulb2')).toBe(true);
    expect(switchFor(boards.house, ['bulb1']) && switchFor(boards.house, ['bulb2'])).toBeTruthy();
    expect(measuresPd(boards.cellAndVoltmeter, 'voltmeter1', 'cell1')).toBe(false); // no current is drawn yet
    expect(measuresPd(toggle(boards.cellAndVoltmeter, 'switch1'), 'voltmeter1', 'cell1')).toBe(true);
    expect(measuresCurrent(boards.meteredResistor, 'ammeter1', 'resistor1') && measuresPd(boards.meteredResistor, 'voltmeter1', 'resistor1')).toBe(true);
    expect(measuresCurrent(boards.meteredBulb, 'ammeter1', 'bulb1') && measuresPd(boards.meteredBulb, 'voltmeter1', 'bulb1')).toBe(true);
  });
});
