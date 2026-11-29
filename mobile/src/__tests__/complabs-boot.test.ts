// Ported from web/src/complabs/boot/boot.test.ts (the same cases against the app's copy of the logic).
import { checkTask } from '@/features/labs/computer/task';
import {
  actionOptions, answerLabel, biosCheckTasks, biosOf, biosTasks, bootFrom, bootOptions, factoryOrder, isRight, jumbled, moved, optionsOf, orderRight, press, questions, rightOrder, round,
  stageOptions, stages, type Bios, type BiosKey, type BiosWorld, type Device, type Machine,
} from '@/features/labs/computer/boot/boot';

const keys = (b: Bios, ...ks: BiosKey[]) => ks.reduce(press, b);

describe('the boot sequence', () => {
  it('is power, self-test, boot device, loader, operating system, log in', () => {
    expect(rightOrder).toEqual(['power', 'post', 'firmware', 'loader', 'os', 'login']);
    expect(orderRight(rightOrder)).toBe(true);
    expect(orderRight(['post', 'power', 'firmware', 'loader', 'os', 'login'])).toBe(false);
    expect(orderRight(rightOrder.slice(0, 5))).toBe(false);
  });

  it('is never dealt already in order', () => {
    for (let seed = 0; seed < 300; seed++) {
      const order = jumbled(seed);
      expect(orderRight(order)).toBe(false);
      expect([...order].sort()).toEqual([...rightOrder].sort());
    }
  });

  it('moves a stage one place and stops at the ends', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('says of every stage what it does, what it checks and how it fails', () => {
    for (const s of stages) {
      expect(s.does.length).toBeGreaterThan(60);
      expect(s.checks.length).toBeGreaterThan(20);
      expect(s.failures.length).toBeGreaterThan(0);
    }
  });
});

describe('the BIOS setup', () => {
  const machine: Machine = { hdd: 'os', usb: 'installer', dvd: 'none' };

  it('starts from the first device in the order that has a boot record', () => {
    expect(bootFrom(machine, ['hdd', 'usb', 'dvd', 'net']).device).toBe('hdd');
    expect(bootFrom(machine, ['usb', 'hdd', 'dvd', 'net']).device).toBe('usb');
    expect(bootFrom(machine, ['dvd', 'net', 'usb', 'hdd']).device).toBe('usb');
    const r = bootFrom(machine, ['dvd', 'net', 'usb', 'hdd']);
    expect(r.tried.map((t) => [t.device, t.found])).toEqual([['dvd', false], ['net', false], ['usb', true]]);
  });

  it('passes over a flash drive of documents and a music disc', () => {
    expect(bootFrom({ hdd: 'os', usb: 'data', dvd: 'music' }, ['usb', 'dvd', 'hdd', 'net']).device).toBe('hdd');
  });

  it('finds no boot device when nothing has a boot record', () => {
    const r = bootFrom({ hdd: 'blank', usb: 'none', dvd: 'none' }, factoryOrder);
    expect(r.device).toBeNull();
    expect(r.says).toContain('No boot device found');
    expect(r.tried).toHaveLength(4);
  });

  it('moves the highlight with the arrows and the device with + and −', () => {
    let b = biosOf(['hdd', 'dvd', 'usb', 'net']);
    b = keys(b, 'up');
    expect(b.cursor).toBe(0);
    b = keys(b, 'down', 'down');
    expect(b.cursor).toBe(2);
    b = keys(b, 'raise');
    expect(b.order).toEqual(['hdd', 'usb', 'dvd', 'net']);
    expect(b.cursor).toBe(1);
    b = keys(b, 'raise', 'raise');
    expect(b.order).toEqual(['usb', 'hdd', 'dvd', 'net']);
    expect(b.cursor).toBe(0);
    b = keys(b, 'lower', 'lower', 'lower', 'lower');
    expect(b.order).toEqual(['hdd', 'dvd', 'net', 'usb']);
    expect(b.cursor).toBe(3);
  });

  it('keeps a change only when it is saved', () => {
    const changed = keys(biosOf(['hdd', 'dvd', 'usb', 'net']), 'down', 'down', 'raise', 'raise');
    const left = press(changed, 'exit');
    expect(left.open).toBe(false);
    expect(left.saved).toEqual(['hdd', 'dvd', 'usb', 'net']);
    expect(left.order).toEqual(left.saved);
    const saved = press(changed, 'save');
    expect(saved.open).toBe(false);
    expect(saved.saved).toEqual(['usb', 'hdd', 'dvd', 'net']);
    // Outside setup the arrows do nothing; Del opens it again.
    expect(press(saved, 'raise')).toBe(saved);
    expect(press(saved, 'enter').open).toBe(true);
  });

  // Put a device first with the keys, as a learner would.
  function first(w: BiosWorld, d: Device): Bios {
    let b = w.bios;
    while (b.order[b.cursor] !== d) b = press(b, b.order.indexOf(d) > b.cursor ? 'down' : 'up');
    while (b.cursor > 0) b = press(b, 'raise');
    return b;
  }
  const wanted: Record<string, Device> = { 'usb-first': 'usb', 'hdd-first': 'hdd', 'dvd-first': 'dvd', 'check-usb': 'usb', 'check-hdd': 'hdd' };

  it.each([...biosTasks, ...biosCheckTasks].map((t) => [t.id, t] as const))('%s: not done at the start, not done unsaved, done when saved', (id, task) => {
    const w = task.start();
    expect(checkTask(task, w).done).toBe(false);
    const set = first(w, wanted[id] as Device);
    expect(checkTask(task, { ...w, bios: set }).done).toBe(false);
    expect(checkTask(task, { ...w, bios: press(set, 'exit') }).done).toBe(false);
    expect(checkTask(task, { ...w, bios: press(set, 'save') }).done).toBe(true);
  });

  it('passes any saved order that starts from the right device', () => {
    const task = biosCheckTasks[0]!;
    const w = task.start();
    // The DVD holds a rescue disc: USB must come before it and before the hard disk.
    expect(checkTask(task, { ...w, bios: { ...w.bios, open: false, saved: ['net', 'usb', 'dvd', 'hdd'] } }).done).toBe(true);
    expect(checkTask(task, { ...w, bios: { ...w.bios, open: false, saved: ['dvd', 'usb', 'hdd', 'net'] } }).done).toBe(false);
  });
});

describe('the questions', () => {
  it('each have one answer among their options, and a reason', () => {
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    for (const q of questions) {
      expect(optionsOf(q).map((o) => o.value)).toContain(q.answer);
      expect(answerLabel(q)).not.toBe('');
      expect(q.why.length).toBeGreaterThan(30);
      expect(isRight(q, q.answer)).toBe(true);
      expect(isRight(q, undefined)).toBe(false);
    }
    expect(stageOptions).toHaveLength(6);
    expect(actionOptions).toHaveLength(5);
    expect(bootOptions).toHaveLength(2);
  });

  it('use every stage and every action as an answer somewhere', () => {
    const answers = new Set(questions.map((q) => q.answer));
    for (const o of [...stageOptions, ...actionOptions, ...bootOptions]) expect(answers).toContain(o.value);
  });

  it('deal a round of so many of each kind, the same for the same seed', () => {
    const r = round(5, 3, 2, 2);
    expect(r.map((q) => q.kind)).toEqual(['fault', 'fault', 'fault', 'action', 'action', 'boot', 'boot']);
    expect(new Set(r.map((q) => q.id)).size).toBe(7);
    expect(round(5, 3, 2, 2)).toEqual(r);
    expect(round(6, 3, 2, 2).map((q) => q.id)).not.toEqual(r.map((q) => q.id));
  });
});
