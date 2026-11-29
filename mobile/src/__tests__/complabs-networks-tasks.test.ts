// Ported from web/src/complabs/networks/tasks.test.ts (the same cases against the app's copy of the logic).
import { checkTask } from '@/features/labs/computer/task';
import {
  addDevice, between, byName, cutLink, fitTerminator, join, power, removeDevice, removeLink, renewLink, sendPacket,
  type DeviceKind, type Medium, type Net,
} from '@/features/labs/computer/networks/net';
import { answer, itemOf } from '@/features/labs/computer/networks/scopes';
import { allMastery, guided, mastery, practice, type NetTask, type Work } from '@/features/labs/computer/networks/tasks';

// The steps of a solution, by the names the learner sees.
type Step = (w: Work) => Work;
const ok = (r: Net | string): Net => { if (typeof r === 'string') throw new Error(r); return r; };
const id = (net: Net, name: string) => { const d = byName(net, name); if (!d) throw new Error(`no ${name}`); return d.id; };
const on = (f: (n: Net) => Net): Step => (w) => ({ ...w, net: f(w.net) });
const put = (kind: DeviceKind, x = 300, y = 200): Step => on((n) => ok(addDevice(n, kind, x, y)));
const putMany = (kind: DeviceKind, n: number, x = 80, y = 300): Step => (w) => Array.from({ length: n }).reduce<Work>((acc, _, i) => put(kind, x + i * 60, y)(acc), w);
const wire = (a: string, b: string, m: Medium = 'utp'): Step => on((n) => ok(join(n, id(n, a), id(n, b), m)));
const linkOf = (n: Net, a: string, b: string) => (between(n, id(n, a), id(n, b)) as { id: string }).id;
const cut = (a: string, b: string): Step => on((n) => cutLink(n, linkOf(n, a, b)));
const renew = (a: string, b: string): Step => on((n) => renewLink(n, linkOf(n, a, b)));
const unwire = (a: string, b: string): Step => on((n) => removeLink(n, linkOf(n, a, b)));
const send = (a: string, b: string): Step => on((n) => sendPacket(n, id(n, a), id(n, b)).net);
const term = (a: string): Step => on((n) => ok(fitTerminator(n, id(n, a))));
const toggle = (a: string): Step => on((n) => power(n, id(n, a)));
const answerAll: Step = (w) => ({ ...w, quiz: w.quiz && w.quiz.items.reduce((q, i) => answer(q, i, itemOf(i).scope), w.quiz) });
const run = (w: Work, ...steps: Step[]) => steps.reduce((x, f) => f(x), w);
const pcs = (n: number) => Array.from({ length: n }, (_, i) => `Computer ${i + 1}`);
const toSwitch = (names: string[], sw = 'Switch') => names.map((n) => wire(n, sw));
const chain = (names: string[], m: Medium) => names.slice(1).map((n, i) => wire(names[i] as string, n, m));
const online: Step[] = [put('router', 450, 100), put('modem', 540, 100), put('internet', 540, 300), wire('Router', 'Switch'), wire('Modem', 'Router'), wire('Modem', 'Internet', 'coax')];

const solutions: Record<string, Step[]> = {
  devices: [put('switch'), putMany('pc', 3)],
  utp: toSwitch(pcs(3)),
  switch: [send('Computer 1', 'Computer 3')],
  hub: [send('Computer 1', 'Computer 3')],
  'star-cut': [cut('Computer 2', 'Switch'), send('Computer 1', 'Computer 3'), send('Computer 1', 'Computer 2')],
  bus: [...chain(pcs(4), 'coax'), term('Computer 1'), term('Computer 4')],
  'bus-cut': [cut('Computer 2', 'Computer 3'), send('Computer 1', 'Computer 2')],
  ring: [...chain([...pcs(4), 'Computer 1'], 'utp'), cut('Computer 1', 'Computer 2'), send('Computer 1', 'Computer 2')],
  mesh: [...['Router 1', 'Router 2', 'Router 3', 'Router 4'].flatMap((a, i, r) => r.slice(i + 1).map((b) => wire(a, b))), cut('Router 1', 'Router 2'), send('Computer 1', 'Computer 2')],
  fibre: [wire('Switch', 'Switch 2', 'fibre'), send('Computer 1', 'Computer 4')],
  wifi: [put('wap', 450, 110), put('laptop', 500, 250), put('phone', 520, 340), wire('Access point', 'Switch'), wire('Laptop', 'Access point', 'wifi'), wire('Phone', 'Access point', 'wifi'), send('Phone', 'Computer 1')],
  internet: [put('router', 350, 160), put('modem', 450, 160), wire('Router', 'Switch'), wire('Modem', 'Router'), wire('Modem', 'Internet', 'fibre'), send('Computer 1', 'Internet')],
  kinds: [answerAll],
  room: [put('switch'), putMany('pc', 4), put('printer', 300, 60), ...toSwitch([...pcs(4), 'Printer'])],
  office: [put('switch'), putMany('pc', 3), put('server', 200, 60), ...toSwitch([...pcs(3), 'Server']), ...online],
  'old-lab': [putMany('pc', 5, 60, 200), ...chain(pcs(5), 'coax'), term('Computer 1'), term('Computer 5')],
  'fault-print': [renew('Printer', 'Switch')],
  'fault-modem': [unwire('Modem', 'Switch'), wire('Router', 'Switch'), wire('Modem', 'Router')],
  'kinds-practice': [answerAll],
  'm-star': [put('switch'), putMany('pc', 5), put('printer', 200, 60), ...toSwitch([...pcs(5), 'Printer']), ...online],
  'm-staff': [put('switch'), putMany('pc', 3), put('printer', 200, 60), put('wap', 100, 100), put('phone', 40, 40), put('phone', 120, 40), ...toSwitch([...pcs(3), 'Printer', 'Access point']),
    wire('Phone', 'Access point', 'wifi'), wire('Phone 2', 'Access point', 'wifi'), ...online],
  'm-blocks': [put('switch', 150, 100), putMany('pc', 3, 60, 300), put('switch', 450, 100), putMany('pc', 3, 360, 300),
    ...toSwitch(pcs(3)), ...toSwitch(['Computer 4', 'Computer 5', 'Computer 6'], 'Switch 2'), wire('Switch', 'Switch 2', 'fibre')],
  'm-ring': [putMany('pc', 5), ...chain([...pcs(5), 'Computer 1'], 'utp')],
  'm-fault-server': [renew('Computer 3', 'Switch')],
  'm-fault-bus': [term('Computer 5')],
  'm-fault-line': [renew('Router', 'Modem')],
  'm-fault-ring': [renew('Computer 3', 'Computer 4')],
  'm-fault-wap': [toggle('Access point')],
  'm-kinds': [answerAll],
};

const all: NetTask[] = [...guided, ...practice(4), ...allMastery.builds, ...allMastery.faults, ...mastery(9)];
const task = (tid: string) => all.find((t) => t.id === tid) as NetTask;
const solve = (t: NetTask) => run(t.start(), ...(solutions[t.id] as Step[]));
const unmet = (t: NetTask, w: Work) => checkTask(t, w).conditions.filter((c) => !c.met).map((c) => c.says);

describe('the networks tasks', () => {
  it.each(all.map((t) => [t.id, t] as const))('%s: not done at the start, done by its solution', (_, t) => {
    expect(checkTask(t, t.start()).done).toBe(false);
    expect(unmet(t, solve(t))).toEqual([]);
    expect(new Set(t.conditions.map((c) => c.says)).size).toBe(t.conditions.length);
  });

  it('counts a packet only when sent after the last change', () => {
    const t = task('star-cut');
    const early = run(t.start(), send('Computer 1', 'Computer 3'), cut('Computer 2', 'Switch'), send('Computer 1', 'Computer 2'));
    expect(unmet(t, early)).toEqual(['After the cut, a packet from Computer 1 reached Computer 3']);
  });

  it('does not take a bus with one terminator, or a ring left open', () => {
    const bus = task('bus');
    expect(unmet(bus, run(bus.start(), ...chain(pcs(4), 'coax'), term('Computer 1')))).toEqual(['There is a terminator at each end of the bus', 'Computer 1 can reach Computer 4']);
    const ring = task('m-ring');
    expect(unmet(ring, run(ring.start(), putMany('pc', 5), ...chain(pcs(5), 'utp')))).toEqual(['The five joined in a ring by twisted pair', 'Every computer can reach every other']);
  });

  it('does not take a hub for the switch, or the modem straight on the switch', () => {
    const t = task('m-star');
    const hub = run(t.start(), put('hub'), putMany('pc', 5), put('printer', 200, 60), ...toSwitch([...pcs(5), 'Printer'], 'Hub'));
    expect(unmet(t, hub)).toContain('Five computers, a printer and a switch');
    const noRouter = run(t.start(), put('switch'), putMany('pc', 5), put('printer', 200, 60), ...toSwitch([...pcs(5), 'Printer']), put('modem', 500, 100), put('internet', 540, 300), wire('Modem', 'Switch'), wire('Modem', 'Internet', 'coax'));
    expect(unmet(t, noRouter)).toEqual(['The switch is joined to a router, and the router to a modem', 'Every computer can reach the internet']);
  });

  it('wants each block\'s computers on its own switch', () => {
    const t = task('m-blocks');
    const crossed = run(t.start(), put('switch', 150, 100), putMany('pc', 3, 360, 300), put('switch', 450, 100), putMany('pc', 3, 60, 300));
    // Copper across 250 m is refused, so the crossing cables cannot be laid.
    expect(join(crossed.net, id(crossed.net, 'Computer 1'), id(crossed.net, 'Switch'), 'utp')).toMatch(/250 m apart/);
  });

  it('marks a fault mended by re-laying or by replacing sound cables as not found', () => {
    const t = task('fault-print');
    expect(unmet(t, run(t.start(), renew('Printer', 'Switch'), renew('Computer 1', 'Switch')))).toEqual(['Every cable that was sound is still in place, not replaced']);
    const relaid = run(t.start(), on((n) => removeDevice(n, id(n, 'Printer'))), put('printer', 300, 360), wire('Printer', 'Switch'));
    expect(unmet(t, relaid)).toEqual(['No device was added or taken away']);
    const m = task('m-fault-server');
    // The faulty cable may be taken out and a new one laid; a sound one may not.
    expect(unmet(m, run(m.start(), unwire('Computer 3', 'Switch'), wire('Computer 3', 'Switch')))).toEqual([]);
    expect(unmet(m, run(m.start(), renew('Computer 3', 'Switch'), unwire('Computer 1', 'Switch'), wire('Computer 1', 'Switch')))).toEqual(['Every cable that was sound is still in place, not replaced']);
  });

  it('wants every question right', () => {
    const t = task('m-kinds');
    const w = solve(t);
    const first = (w.quiz as NonNullable<Work['quiz']>).items[0] as string;
    const wrong = { ...w, quiz: answer(w.quiz as NonNullable<Work['quiz']>, first, itemOf(first).scope === 'LAN' ? 'WAN' : 'LAN') };
    expect(unmet(t, wrong)).toEqual([itemOf(first).says]);
  });

  it('draws a build, a fault and five questions of every kind afresh for each attempt', () => {
    const seen = new Set<string>();
    for (let s = 1; s < 40; s++) {
      const [b, f, q] = mastery(s) as [NetTask, NetTask, NetTask];
      seen.add(b.id).add(f.id);
      const items = (q.start().quiz as NonNullable<Work['quiz']>).items;
      expect(items).toHaveLength(5);
      expect(new Set(items.map((i) => itemOf(i).scope)).size).toBe(4);
      expect(q.start().exam).toBe(true);
    }
    expect(seen.size).toBe(allMastery.builds.length + allMastery.faults.length);
    const look = (s: number) => mastery(s).map((t) => [t.id, t.start().quiz?.items]);
    expect(look(3)).toEqual(look(3));
  });
});
