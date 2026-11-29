// Ported from web/src/complabs/basics/basics.test.ts (the same cases against the app's copy of the logic).
import { checkTask, type LabTask } from '@/features/labs/computer/task';
import {
  activeWindow, answer, close, cutPower, deskCheck, deskPractice, deskTasks, drop, focus, freshDesk, itemOf, launch, maximise, menuFor, minimise, on, open, power, remove, save, select,
  switchWindow, taskbar, toggleStart, type, wake, windowOf, type Desk,
} from '@/features/labs/computer/basics/desk';
import { comboOf, comboSays, insert, keyOf, keyQuestions, keyRight, keyRound, keys, lineCheck, lineOf, lineTasks, shortcutRight, shortcuts, strike, type Line } from '@/features/labs/computer/basics/keys';
import { drills, fastEnough, fingerOf, fingerOfKey, fingers, homeKeys, homeTry, passages, pressHome, score, typedTo, typingOf } from '@/features/labs/computer/basics/typing';

const run = <S,>(start: S, ...steps: ((s: S) => S)[]) => steps.reduce((s, f) => f(s), start);

describe('the desktop', () => {
  it('selects on a click and opens on a double-click', () => {
    const d = select(freshDesk(), 'notes');
    expect(d.selected).toBe('notes');
    expect(d.windows).toHaveLength(0);
    const o = open(d, 'notes');
    expect(windowOf(o, 'notes')?.state).toBe('normal');
    // A file is not a program: it is selected, and no window opens here.
    expect(open(freshDesk(), 'photo').windows).toHaveLength(0);
  });

  it('opens a program once: launching it again brings its window to the front', () => {
    const d = run(freshDesk(), (x) => launch(x, 'notes'), (x) => launch(x, 'paint'), (x) => minimise(x, 'notes'), (x) => launch(x, 'notes'));
    expect(d.windows.map((w) => w.app)).toEqual(['paint', 'notes']);
    expect(windowOf(d, 'notes')?.state).toBe('normal');
  });

  it('gives a menu on the right button, from which a file is deleted to the bin', () => {
    const m = menuFor(freshDesk(), 'old');
    expect(m.menu).toBe('old');
    const d = remove(m, 'old');
    expect(d.menu).toBeNull();
    expect(itemOf(d, 'old')?.at).toBe('bin');
    // A program's icon and the bin itself are not deleted.
    expect(remove(freshDesk(), 'notes')).toMatchObject({ items: freshDesk().items });
    expect(itemOf(remove(freshDesk(), 'bin'), 'bin')?.at).toBe('desktop');
  });

  it('drops a file into a folder or the bin, and nowhere else', () => {
    expect(itemOf(drop(freshDesk(), 'photo', 'pictures'), 'photo')?.at).toBe('pictures');
    expect(itemOf(drop(freshDesk(), 'photo', 'bin'), 'photo')?.at).toBe('bin');
    expect(drop(freshDesk(), 'photo', 'notes')).toEqual(freshDesk());
    expect(drop(freshDesk(), 'photo', 'photo')).toEqual(freshDesk());
    expect(itemOf(drop(freshDesk(), 'notes', 'pictures'), 'notes')?.at).toBe('desktop');
    expect(on(drop(freshDesk(), 'photo', 'pictures'), 'desktop').map((i) => i.id)).not.toContain('photo');
  });

  it('maximises, restores, minimises and closes a window', () => {
    let d = launch(freshDesk(), 'notes');
    d = maximise(d, 'notes');
    expect(windowOf(d, 'notes')?.state).toBe('max');
    d = maximise(d, 'notes');
    expect(windowOf(d, 'notes')?.state).toBe('normal');
    d = minimise(d, 'notes');
    expect(windowOf(d, 'notes')?.state).toBe('min');
    expect(activeWindow(d)).toBeUndefined();
    d = close(d, 'notes');
    expect(d.windows).toHaveLength(0);
  });

  it('works the taskbar as Windows does: restore, bring forward, or minimise the one in front', () => {
    let d = run(freshDesk(), (x) => launch(x, 'notes'), (x) => launch(x, 'paint'));
    expect(activeWindow(d)?.app).toBe('paint');
    d = taskbar(d, 'notes');
    expect(activeWindow(d)?.app).toBe('notes');
    d = taskbar(d, 'notes');
    expect(windowOf(d, 'notes')?.state).toBe('min');
    expect(activeWindow(d)?.app).toBe('paint');
    d = taskbar(d, 'notes');
    expect(windowOf(d, 'notes')?.state).toBe('normal');
    expect(activeWindow(d)?.app).toBe('notes');
    expect(activeWindow(focus(d, 'paint'))?.app).toBe('paint');
    expect(activeWindow(switchWindow(d))?.app).toBe('paint');
  });

  it('asks before closing unsaved work, and loses it only if told to', () => {
    const d = type(launch(freshDesk(), 'notes'), 'Essay');
    expect(windowOf(d, 'notes')?.unsaved).toBe(true);
    const asked = close(d, 'notes');
    expect(asked.asks).toEqual({ kind: 'close', app: 'notes' });
    // Nothing else can be done until it is answered.
    expect(launch(asked, 'paint')).toBe(asked);
    expect(answer(asked, 'cancel').windows).toHaveLength(1);
    const savedFirst = answer(asked, 'save');
    expect(savedFirst.windows).toHaveLength(0);
    expect(savedFirst.lost).toEqual([]);
    expect(answer(asked, 'discard').lost).toEqual(['Notes']);
    expect(close(save(d, 'notes'), 'notes').asks).toBeNull();
  });

  it('shuts down from the Start menu, asking first when work is unsaved', () => {
    const clean = power(toggleStart(launch(freshDesk(), 'paint')), 'off');
    expect(clean.power).toBe('off');
    expect(clean.windows).toHaveLength(0);
    const d = type(launch(freshDesk(), 'notes'), 'Essay');
    const asked = power(d, 'off');
    expect(asked.power).toBe('on');
    expect(asked.asks).toEqual({ kind: 'shutdown' });
    expect(answer(asked, 'cancel').power).toBe('on');
    const anyway = answer(asked, 'discard');
    expect(anyway.power).toBe('off');
    expect(anyway.lost).toEqual(['Notes']);
    expect(power(save(d, 'notes'), 'off')).toMatchObject({ power: 'off', lost: [] });
    expect(power(d, 'restarted').asks).toEqual({ kind: 'shutdown' });
    expect(power(d, 'asleep')).toMatchObject({ power: 'asleep', lost: [] });
    expect(wake(power(d, 'asleep')).windows).toHaveLength(1);
  });

  it('loses unsaved work when the power is cut', () => {
    const d = cutPower(type(launch(freshDesk(), 'notes'), 'Essay'));
    expect(d.power).toBe('cut');
    expect(d.lost).toEqual(['Notes']);
    expect(cutPower(freshDesk()).lost).toEqual([]);
    // Nothing works while it is off.
    expect(launch(d, 'paint')).toBe(d);
  });

  // A written solution for each task: what a learner who knows how would do.
  const solutions: Record<string, (d: Desk) => Desk> = {
    click: (d) => select(d, 'paint'),
    double: (d) => open(d, 'calculator'),
    right: (d) => remove(menuFor(d, 'old'), 'old'),
    drag: (d) => drop(d, 'photo', 'pictures'),
    windows: (d) => run(d, (x) => open(x, 'notes'), (x) => maximise(x, 'notes'), (x) => open(x, 'calculator'), (x) => minimise(x, 'calculator')),
    switch: (d) => run(d, (x) => close(x, 'calculator'), (x) => taskbar(x, 'paint')),
    shutdown: (d) => run(d, (x) => save(x, 'notes'), toggleStart, (x) => power(x, 'off')),
    tidy: (d) => run(d, (x) => drop(x, 'photo', 'pictures'), (x) => drop(x, 'old', 'bin'), (x) => close(x, 'paint')),
    'two-windows': (d) => run(d, (x) => close(x, 'calculator'), (x) => launch(x, 'paint'), (x) => taskbar(x, 'notes')),
    restart: (d) => run(d, (x) => save(x, 'notes'), (x) => power(x, 'off')),
    'check-desk': (d) => run(d, (x) => drop(x, 'photo', 'pictures'), (x) => remove(x, 'old'), (x) => close(x, 'notes'), (x) => answer(x, 'save'), (x) => power(x, 'off')),
  };
  const all: LabTask<Desk>[] = [...deskTasks, ...deskPractice, ...deskCheck];

  it.each(all.map((t) => [t.id, t] as const))('%s: not done at the start, done by its solution', (id, task) => {
    expect(checkTask(task, task.start()).done).toBe(false);
    expect(checkTask(task, (solutions[id] as (d: Desk) => Desk)(task.start())).conditions).toEqual(task.conditions.map((c) => ({ says: c.says, met: true })));
  });

  it('does not pass a shut down that lost work, nor a cut of the power', () => {
    const task = deskTasks.find((t) => t.id === 'shutdown')!;
    const anyway = answer(power(task.start(), 'off'), 'discard');
    expect(checkTask(task, anyway).conditions.map((c) => c.met)).toEqual([true, false]);
    expect(checkTask(task, cutPower(task.start())).conditions.map((c) => c.met)).toEqual([false, false]);
    expect(checkTask(task, power(save(task.start(), 'notes'), 'restarted')).done).toBe(false);
  });

  it('does not pass a double-click for a click, nor a minimised window for a closed one', () => {
    expect(checkTask(deskTasks[0]!, open(freshDesk(), 'paint')).done).toBe(false);
    const sw = deskTasks.find((t) => t.id === 'switch')!;
    expect(checkTask(sw, run(sw.start(), (x) => minimise(x, 'calculator'), (x) => focus(x, 'paint'))).done).toBe(false);
  });
});

describe('the keyboard', () => {
  it('has every key once, none drawn over another', () => {
    expect(new Set(keys.map((k) => k.id)).size).toBe(keys.length);
    expect(keys).toHaveLength(104);
    for (const a of keys) {
      for (const b of keys) {
        if (a === b) continue;
        const apart = a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.h <= b.y + 1e-9 || b.y + b.h <= a.y + 1e-9;
        expect(apart).toBe(true);
      }
    }
    expect(keys.filter((k) => k.group === 'function').map((k) => k.name)).toEqual(Array.from({ length: 12 }, (_, i) => `F${i + 1}`));
    expect(keys.filter((k) => k.group === 'numeric')).toHaveLength(17);
    expect(keys.filter((k) => k.group === 'cursor').map((k) => k.name).sort()).toEqual(['Down arrow', 'End', 'Home', 'Left arrow', 'Page Down', 'Page Up', 'Right arrow', 'Up arrow']);
    expect(keys.filter((k) => /^[A-Z]$/.test(k.id))).toHaveLength(26);
  });

  it('marks a found key by its name or its group', () => {
    const q = (id: string) => keyQuestions.find((x) => x.id === id)!;
    expect(keyRight(q('backspace'), 'Backspace')).toBe(true);
    expect(keyRight(q('backspace'), 'Delete')).toBe(false);
    expect(keyRight(q('delete'), 'Delete')).toBe(true);
    expect(keyRight(q('shift'), 'ShiftLeft')).toBe(true);
    expect(keyRight(q('shift'), 'ShiftRight')).toBe(true);
    expect(keyRight(q('shift'), 'Caps Lock')).toBe(false);
    expect(keyRight(q('enter'), 'NumEnt')).toBe(true);
    expect(keyRight(q('g-function'), 'F7')).toBe(true);
    expect(keyRight(q('g-function'), 'Esc')).toBe(false);
    expect(keyRight(q('g-numeric'), 'Num5')).toBe(true);
    expect(keyRight(q('g-numeric'), '5')).toBe(false);
    expect(keyRight(q('g-cursor'), 'Home')).toBe(true);
    for (const x of keyQuestions) expect(keys.some((k) => keyRight(x, k.id))).toBe(true);
  });

  it('writes a combination with the held keys first, in the usual order', () => {
    expect(comboOf(['Ctrl'], 'C')).toBe('Ctrl+C');
    expect(comboOf(new Set(['Alt', 'Ctrl'] as const), 'Delete')).toBe('Ctrl+Alt+Delete');
    expect(comboSays('Ctrl+Alt+Delete')).toBe('Ctrl + Alt + Del');
    const by = (id: string) => shortcuts.find((s) => s.id === id)!;
    expect(by('copy').combo).toBe('Ctrl+C');
    expect(by('cut').combo).toBe('Ctrl+X');
    expect(by('paste').combo).toBe('Ctrl+V');
    expect(by('undo').combo).toBe('Ctrl+Z');
    expect(by('save').combo).toBe('Ctrl+S');
    expect(by('print').combo).toBe('Ctrl+P');
    expect(shortcutRight(by('copy'), 'Ctrl+C')).toBe(true);
    expect(shortcutRight(by('copy'), 'C')).toBe(false);
    expect(shortcutRight(by('copy'), 'Ctrl+Shift+C')).toBe(false);
    expect(new Set(shortcuts.map((s) => s.combo)).size).toBe(shortcuts.length);
    // Every combination can be made from keys on the board.
    for (const s of shortcuts) {
      const last = s.combo.split('+').pop()!;
      expect(keys.some((k) => (k.name.length === 1 ? k.name.toUpperCase() : k.name) === last)).toBe(true);
    }
  });

  it('deals a round of keys then shortcuts, the same for the same seed', () => {
    const r = keyRound(3, 4, 4);
    expect(r.map((q) => q.kind)).toEqual(['key', 'key', 'key', 'key', 'shortcut', 'shortcut', 'shortcut', 'shortcut']);
    expect(new Set(r.map((q) => q.q.id)).size).toBe(8);
    expect(keyRound(3, 4, 4)).toEqual(r);
  });

  const press = (l: Line, ...ids: string[]) => ids.reduce((x, id) => strike(x, id), l);
  const word = (l: Line, w: string) => [...w].reduce((x, c) => strike(x, c === ' ' ? 'Space' : keys.find((k) => k.char === c.toLowerCase())!.id), l);

  it('removes to the left with Backspace and to the right with Delete', () => {
    expect(strike(lineOf('abc', 1), 'Backspace')).toMatchObject({ text: 'bc', caret: 0 });
    expect(strike(lineOf('abc', 1), 'Delete')).toMatchObject({ text: 'ac', caret: 1 });
    expect(strike(lineOf('abc', 0), 'Backspace')).toMatchObject({ text: 'abc', caret: 0 });
    expect(strike(lineOf('abc', 3), 'Delete')).toMatchObject({ text: 'abc', caret: 3 });
  });

  it('moves the cursor without removing anything', () => {
    expect(press(lineOf('abc'), 'Left arrow', 'Left arrow')).toMatchObject({ text: 'abc', caret: 1 });
    expect(press(lineOf('abc'), 'Home', 'Right arrow')).toMatchObject({ caret: 1 });
    expect(press(lineOf('abc', 0), 'End', 'Right arrow')).toMatchObject({ caret: 3 });
  });

  it('gives one capital with Shift, and capitals until turned off with Caps Lock', () => {
    expect(press(lineOf(''), 'ShiftLeft', 'A', 'B').text).toBe('Ab');
    expect(press(lineOf(''), 'Caps Lock', 'A', 'B', 'Caps Lock', 'C').text).toBe('ABc');
    // Caps Lock leaves the digits alone; Shift gives the sign above the digit.
    expect(press(lineOf(''), 'Caps Lock', '1').text).toBe('1');
    expect(press(lineOf(''), 'ShiftRight', '1').text).toBe('!');
    // Shift with Caps Lock on gives a small letter.
    expect(press(lineOf(''), 'Caps Lock', 'ShiftLeft', 'A').text).toBe('a');
    expect(strike(lineOf(''), 'A', true).text).toBe('A');
    expect(press(lineOf(''), 'Num7', 'Num+').text).toBe('7+');
    expect(strike(lineOf('ab'), 'F5').text).toBe('ab');
    expect(keyOf('Space')?.char).toBe(' ');
    // From a real keyboard a character arrives already shifted.
    expect(insert(lineOf('ab', 1), 'L')).toMatchObject({ text: 'aLb', caret: 2 });
    expect(insert(lineOf('ab'), 'Enter').text).toBe('ab');
  });

  const lineSolutions: Record<string, (l: Line) => Line> = {
    backspace: (l) => strike(l, 'Backspace'),
    delete: (l) => strike(l, 'Delete'),
    shift: (l) => word(strike(l, 'ShiftLeft'), 'lagos'),
    caps: (l) => strike(word(strike(l, 'Caps Lock'), 'waec 2026'), 'Caps Lock'),
    correct: (l) => word(press(l, 'Left arrow', 'Left arrow', 'Backspace', 'Backspace'), 'ei'),
    'check-line': (l) => press(word(press(word(press(l, 'Backspace', 'Home', 'Delete', 'ShiftLeft'), 'd'), 'Right arrow', 'Right arrow', 'Right arrow', 'Delete', 'End'), ''), ','),
  };

  it.each([...lineTasks, lineCheck].map((t) => [t.id, t] as const))('line task %s: not done at the start, done by its solution', (id, task) => {
    expect(checkTask(task, task.start()).done).toBe(false);
    expect(checkTask(task, (lineSolutions[id] as (l: Line) => Line)(task.start())).done).toBe(true);
  });

  it('wants Caps Lock off again', () => {
    const task = lineTasks.find((t) => t.id === 'caps')!;
    expect(checkTask(task, word(strike(task.start(), 'Caps Lock'), 'waec 2026')).conditions.map((c) => c.met)).toEqual([true, false]);
  });
});

describe('typing', () => {
  it('knows the finger for each key', () => {
    expect(fingerOf('a')).toBe('left little');
    expect(fingerOf('f')).toBe('left index');
    expect(fingerOf('G')).toBe('left index');
    expect(fingerOf('j')).toBe('right index');
    expect(fingerOf('h')).toBe('right index');
    expect(fingerOf(';')).toBe('right little');
    expect(fingerOf(' ')).toBe('thumb');
    expect(fingerOf('?')).toBe('right little');
    for (const text of [...drills.map((d) => d.text), ...passages]) for (const c of text) expect(fingerOf(c)).toBeDefined();
  });

  it('counts speed as right characters, five to a word, over the time', () => {
    const target = 'abcde fghij klmno pqrst uvwxy';
    let t = typingOf(target);
    t = typedTo(t, 'a', 1000);
    expect(t.started).toBe(1000);
    t = typedTo(t, target, 1000 + 12_000);
    expect(t.ended).toBe(13_000);
    // 29 characters in 12 seconds: 5.8 words in a fifth of a minute.
    expect(score(t, 99_999)).toEqual({ wpm: 29, accuracy: 100, seconds: 12, wrong: 0 });
    expect(fastEnough(score(t, 0))).toBe(true);
    // Nothing more is taken once it is finished.
    expect(typedTo(t, 'x', 20_000)).toBe(t);
  });

  it('counts a wrong key even when it is corrected', () => {
    let t = typingOf('cat');
    t = typedTo(t, 'c', 0);
    t = typedTo(t, 'cx', 100);
    expect(score(t, 100).wrong).toBe(1);
    t = typedTo(t, 'c', 200);
    t = typedTo(t, 'ca', 300);
    t = typedTo(t, 'cat', 60_000);
    expect(t.strokes).toBe(4);
    expect(t.errors).toBe(1);
    expect(score(t, 0)).toMatchObject({ accuracy: 75, wrong: 0, wpm: 1 });
    expect(fastEnough(score(t, 0))).toBe(false);
  });

  it('takes no more than the passage, and is slow when slow', () => {
    let t = typedTo(typingOf('ab'), 'abcd', 0);
    expect(t.typed).toBe('ab');
    t = typedTo(typedTo(typingOf('hello world'), 'h', 0), 'hello world', 60_000);
    expect(score(t, 0).wpm).toBe(2);
    expect(fastEnough(score(t, 0))).toBe(false);
    expect(score(typingOf('x'), 5).wpm).toBe(0);
  });

  it('gives every key the touch typist uses a finger, and leaves the rest alone', () => {
    const letters = keys.filter((k) => k.y >= 1.5 && k.x < 15);
    // Every letter, digit and mark, and the edge keys the little fingers work.
    for (const k of letters.filter((x) => x.char !== undefined)) expect(fingerOfKey(k)).toBe(fingerOf(k.char!));
    expect(['Tab', 'Caps Lock', 'ShiftLeft'].map((id) => fingerOfKey(keyOf(id)!))).toEqual(['left little', 'left little', 'left little']);
    expect(['Backspace', 'Enter', 'ShiftRight'].map((id) => fingerOfKey(keyOf(id)!))).toEqual(['right little', 'right little', 'right little']);
    expect(fingerOfKey(keyOf('Space')!)).toBe('thumb');
    for (const id of ['CtrlLeft', 'AltLeft', 'WinRight', 'Esc', 'Up arrow', 'Num7']) expect(fingerOfKey(keyOf(id)!)).toBeUndefined();
    // The fingers in order across the board, each resting on its home key.
    expect(fingers.filter((f) => f.finger !== 'thumb').map((f) => f.home)).toEqual([...homeKeys]);
    for (const f of fingers) expect(fingerOf(f.home)).toBe(f.finger);
  });

  it('takes F and then J for the first try, naming a wrong key and waiting for the right one', () => {
    let t = pressHome(homeTry, 'd');
    expect(t).toEqual({ want: 'f', last: { char: 'd', right: false } });
    t = pressHome(t, 'F');
    expect(t).toEqual({ want: 'j', last: { char: 'f', right: true } });
    // F again is wrong now: J is next.
    t = pressHome(t, 'f');
    expect(t.want).toBe('j');
    expect(t.last).toEqual({ char: 'f', right: false });
    t = pressHome(t, 'j');
    expect(t).toEqual({ want: null, last: { char: 'j', right: true } });
    // Done is done.
    expect(pressHome(t, 'k')).toBe(t);
  });
});
