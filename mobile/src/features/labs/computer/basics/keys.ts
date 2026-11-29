// Copied from web/src/complabs/basics/keys.ts; keep the two in step.
// The keyboard: where every key is, which group it belongs to, what the
// special keys do, the common shortcuts, and a one-line editor that the
// keys work on (so Backspace against Delete, and Shift against Caps Lock,
// are learnt by using them). No React here.

import { shuffled } from '../random';
import type { LabTask } from '../task';

export type Group = 'alphanumeric' | 'function' | 'special' | 'cursor' | 'numeric';
export const groupName: Record<Group, string> = {
  alphanumeric: 'Alphanumeric keys', function: 'Function keys', special: 'Special keys', cursor: 'Cursor-control keys', numeric: 'Numeric keypad',
};
export const groupDoes: Record<Group, string> = {
  alphanumeric: 'The letters A to Z, the digits 0 to 9 and the punctuation marks, laid out as on a typewriter (QWERTY).',
  function: 'F1 to F12, along the top. What each does depends on the program: F1 is usually Help, F5 refreshes, F12 is often Save As.',
  special: 'Keys that give commands or change what other keys do: Enter, Esc, Tab, Caps Lock, Shift, Ctrl, Alt, Backspace, Delete, the space bar and the Windows key.',
  cursor: 'The four arrow keys, Home, End, Page Up and Page Down: they move the cursor without typing anything.',
  numeric: 'Digits and arithmetic signs set out like a calculator, for entering numbers quickly. Num Lock switches it between digits and cursor movement.',
};

export interface Key {
  // Unique on the board (the left Shift and the right Shift are two keys).
  id: string;
  // What is printed on it.
  label: string;
  // What it is called: both Shift keys are "Shift".
  name: string;
  group: Group;
  // What it types, alone and with Shift.
  char?: string;
  shift?: string;
  // Where it is drawn, in key widths.
  x: number; y: number; w: number; h: number;
}

type Spec = readonly [label: string, name?: string, width?: number, group?: Group, id?: string];
const shifted: Record<string, string> = {
  '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^', '7': '&', '8': '*', '9': '(', '0': ')', '-': '_', '=': '+',
  '[': '{', ']': '}', '\\': '|', ';': ':', '\'': '"', ',': '<', '.': '>', '/': '?',
};
const chars = (s: string): Spec[] => [...s].map((c) => [c.toUpperCase()] as const);
const S = 'special' as const;
const main: readonly (readonly Spec[])[] = [
  [...chars('`1234567890-='), ['Backspace', 'Backspace', 2, S]],
  [['Tab', 'Tab', 1.5, S], ...chars('qwertyuiop[]'), ['\\', '\\', 1.5]],
  [['Caps Lock', 'Caps Lock', 1.75, S], ...chars('asdfghjkl;\''), ['Enter', 'Enter', 2.25, S]],
  [['Shift', 'Shift', 2.25, S, 'ShiftLeft'], ...chars('zxcvbnm,./'), ['Shift', 'Shift', 2.75, S, 'ShiftRight']],
  [['Ctrl', 'Ctrl', 1.25, S, 'CtrlLeft'], ['Win', 'Windows', 1.25, S, 'WinLeft'], ['Alt', 'Alt', 1.25, S, 'AltLeft'], ['', 'Space bar', 6.25, S, 'Space'],
    ['Alt', 'Alt', 1.25, S, 'AltRight'], ['Win', 'Windows', 1.25, S, 'WinRight'], ['Menu', 'Menu', 1.25, S], ['Ctrl', 'Ctrl', 1.25, S, 'CtrlRight']],
];

function build(): Key[] {
  const out: Key[] = [];
  const add = (label: string, name: string, group: Group, x: number, y: number, w = 1, h = 1, id = name) => {
    const k: Key = { id, label, name, group, x, y, w, h };
    if (group === 'alphanumeric') {
      k.char = label.toLowerCase();
      k.shift = shifted[k.char] ?? label.toUpperCase();
    }
    if (id === 'Space') k.char = k.shift = ' ';
    out.push(k);
  };
  // The top row: Esc, the function keys in fours, and three keys few people use.
  add('Esc', 'Esc', 'special', 0, 0);
  for (let i = 1; i <= 12; i++) add(`F${i}`, `F${i}`, 'function', 1 + i + Math.floor((i - 1) / 4) * 0.5 - 0.5 + 0.5, 0);
  ['PrtSc', 'ScrLk', 'Pause'].forEach((n, i) => add(n, n === 'PrtSc' ? 'Print Screen' : n === 'ScrLk' ? 'Scroll Lock' : 'Pause', 'special', 15.5 + i, 0));
  main.forEach((row, r) => {
    let x = 0;
    for (const [label, name, w = 1, group = 'alphanumeric', id] of row) {
      add(label, name ?? label, group, x, r + 1.5, w, 1, id ?? name ?? label);
      x += w;
    }
  });
  // The block between the letters and the keypad.
  ([['Ins', 'Insert', 'special'], ['Home', 'Home', 'cursor'], ['PgUp', 'Page Up', 'cursor']] as const).forEach(([l, n, g], i) => add(l, n, g, 15.5 + i, 1.5));
  ([['Del', 'Delete', 'special'], ['End', 'End', 'cursor'], ['PgDn', 'Page Down', 'cursor']] as const).forEach(([l, n, g], i) => add(l, n, g, 15.5 + i, 2.5));
  add('↑', 'Up arrow', 'cursor', 16.5, 4.5);
  ([['←', 'Left arrow'], ['↓', 'Down arrow'], ['→', 'Right arrow']] as const).forEach(([l, n], i) => add(l, n, 'cursor', 15.5 + i, 5.5));
  // The numeric keypad.
  const pad = (label: string, x: number, y: number, w = 1, h = 1, name = `Keypad ${label}`) => add(label, name, 'numeric', 19 + x, y + 1.5, w, h, `Num${label}`);
  pad('Num', 0, 0, 1, 1, 'Num Lock'); pad('/', 1, 0); pad('*', 2, 0); pad('-', 3, 0);
  pad('7', 0, 1); pad('8', 1, 1); pad('9', 2, 1); pad('+', 3, 1, 1, 2);
  pad('4', 0, 2); pad('5', 1, 2); pad('6', 2, 2);
  pad('1', 0, 3); pad('2', 1, 3); pad('3', 2, 3); pad('Ent', 3, 3, 1, 2, 'Keypad Enter');
  pad('0', 0, 4, 2); pad('.', 2, 4);
  return out;
}

export const keys: readonly Key[] = build();
export const boardSize = { w: 23, h: 6.5 };
export const keyOf = (id: string) => keys.find((k) => k.id === id);

// What the special keys do, for the panel beside the keyboard.
export const keyDoes: Record<string, string> = {
  Enter: 'Ends a paragraph and starts a new line; in a form or a dialog box it means "go on" (OK).',
  Backspace: 'Removes the character to the left of the cursor.',
  Delete: 'Removes the character to the right of the cursor; with a file selected, sends it to the Recycle Bin.',
  Shift: 'Held down while another key is pressed: a letter comes out as a capital, and a key with two signs gives the upper one.',
  'Caps Lock': 'Pressed once, every letter is a capital until it is pressed again. A light shows that it is on. It does not change the digit keys.',
  Tab: 'Moves the cursor to the next tab stop, or to the next box in a form.',
  Esc: 'Escape: cancels what is going on, and closes a menu or a dialog box.',
  Ctrl: 'Control: held down with another key to give a command, as in Ctrl + C to copy.',
  Alt: 'Alternate: held down with another key, as in Alt + Tab to switch windows and Alt + F4 to close one.',
  'Space bar': 'Makes one space between words. It is the longest key.',
  Windows: 'Opens the Start menu.',
  Menu: 'Opens the same menu as the right mouse button.',
  Insert: 'Switches between inserting what is typed and typing over what is there.',
  'Print Screen': 'Takes a picture of the screen.',
  'Num Lock': 'Switches the numeric keypad between digits and cursor movement.',
  Home: 'Moves the cursor to the start of the line.', End: 'Moves the cursor to the end of the line.',
  'Page Up': 'Moves up one screen.', 'Page Down': 'Moves down one screen.',
};

// ------------------------------------------------------------------ find the key

export interface KeyQuestion { id: string; ask: string; names?: readonly string[]; group?: Group; why: string }

export const keyQuestions: readonly KeyQuestion[] = [
  { id: 'backspace', ask: 'the key that removes the character to the left of the cursor', names: ['Backspace'], why: 'Backspace goes back over what was just typed. Delete removes what is to the right.' },
  { id: 'delete', ask: 'the key that removes the character to the right of the cursor', names: ['Delete'], why: 'Delete removes to the right; Backspace removes to the left.' },
  { id: 'shift', ask: 'the key held down to type one capital letter', names: ['Shift'], why: 'Shift works only while it is held. Caps Lock stays on.' },
  { id: 'caps', ask: 'the key that makes every letter a capital until it is pressed again', names: ['Caps Lock'], why: 'Caps Lock is a toggle: on at one press, off at the next.' },
  { id: 'enter', ask: 'the key that starts a new paragraph', names: ['Enter', 'Keypad Enter'], why: 'Enter (Return) ends the paragraph and moves to a new line.' },
  { id: 'tab', ask: 'the key that moves to the next box in a form', names: ['Tab'], why: 'Tab moves on to the next tab stop or the next field.' },
  { id: 'esc', ask: 'the key that cancels and closes a menu', names: ['Esc'], why: 'Esc is Escape.' },
  { id: 'space', ask: 'the key that puts a space between words', names: ['Space bar'], why: 'The space bar, the long key at the bottom.' },
  { id: 'windows', ask: 'the key that opens the Start menu', names: ['Windows'], why: 'The Windows key, between Ctrl and Alt.' },
  { id: 'home', ask: 'the key that moves the cursor to the start of the line', names: ['Home'], why: 'Home goes to the start of the line, End to the end.' },
  { id: 'g-function', ask: 'any function key', group: 'function', why: 'The function keys are F1 to F12, in the top row.' },
  { id: 'g-numeric', ask: 'any key of the numeric keypad', group: 'numeric', why: 'The numeric keypad is the block at the right, set out like a calculator.' },
  { id: 'g-cursor', ask: 'any cursor-control key', group: 'cursor', why: 'The arrows, Home, End, Page Up and Page Down move the cursor.' },
];

export function keyRight(q: KeyQuestion, keyId: string): boolean {
  const k = keyOf(keyId);
  if (!k) return false;
  return q.group ? k.group === q.group : (q.names ?? []).includes(k.name);
}

// ------------------------------------------------------------------ shortcuts

export type Mod = 'Ctrl' | 'Alt' | 'Shift';
export interface Shortcut { id: string; job: string; combo: string; why: string }

export const shortcuts: readonly Shortcut[] = [
  { id: 'copy', job: 'Copy what is selected', combo: 'Ctrl+C', why: 'C for copy. The original stays; a copy waits on the clipboard.' },
  { id: 'cut', job: 'Cut what is selected', combo: 'Ctrl+X', why: 'X like a pair of scissors. The selection is taken away to the clipboard.' },
  { id: 'paste', job: 'Paste what was copied or cut', combo: 'Ctrl+V', why: 'V is beside C and X. What is on the clipboard is put in at the cursor.' },
  { id: 'undo', job: 'Undo the last thing done', combo: 'Ctrl+Z', why: 'Ctrl + Z takes back the last action.' },
  { id: 'redo', job: 'Redo what was just undone', combo: 'Ctrl+Y', why: 'Ctrl + Y does again what Ctrl + Z took back.' },
  { id: 'save', job: 'Save the document', combo: 'Ctrl+S', why: 'S for save.' },
  { id: 'print', job: 'Print the document', combo: 'Ctrl+P', why: 'P for print.' },
  { id: 'all', job: 'Select everything', combo: 'Ctrl+A', why: 'A for all.' },
  { id: 'find', job: 'Find a word in the document', combo: 'Ctrl+F', why: 'F for find.' },
  { id: 'bold', job: 'Make the selected text bold', combo: 'Ctrl+B', why: 'B for bold; Ctrl + I is italic and Ctrl + U underline.' },
  { id: 'open', job: 'Open a document', combo: 'Ctrl+O', why: 'O for open.' },
  { id: 'switch', job: 'Switch to the next open window', combo: 'Alt+Tab', why: 'Alt + Tab goes round the open windows.' },
  { id: 'close', job: 'Close the window in front', combo: 'Alt+F4', why: 'Alt + F4 closes the active window.' },
  { id: 'cad', job: 'Call up the security screen when a program hangs (for Task Manager, or to restart)', combo: 'Ctrl+Alt+Delete', why: 'Ctrl + Alt + Del: three keys, so that it cannot be pressed by accident.' },
];

const modOrder: readonly Mod[] = ['Ctrl', 'Alt', 'Shift'];
export const isMod = (name: string): name is Mod => (modOrder as readonly string[]).includes(name);

// A combination as it is written: the held keys in the usual order, then the key.
export function comboOf(mods: ReadonlySet<Mod> | readonly Mod[], keyName: string): string {
  const held = new Set(mods);
  return [...modOrder.filter((m) => held.has(m)), keyName].join('+');
}
export const comboSays = (combo: string) => combo.replace('Delete', 'Del').split('+').join(' + ');
export const shortcutRight = (s: Shortcut, combo: string) => s.combo === combo;

export type AnyQuestion = { kind: 'key'; q: KeyQuestion } | { kind: 'shortcut'; q: Shortcut };

export function keyRound(seed: number, nKeys: number, nShortcuts: number): AnyQuestion[] {
  return [
    ...shuffled(keyQuestions, seed).slice(0, nKeys).map((q) => ({ kind: 'key' as const, q })),
    ...shuffled(shortcuts, seed + 1).slice(0, nShortcuts).map((q) => ({ kind: 'shortcut' as const, q })),
  ];
}

// ------------------------------------------------------------------ a line to edit

export interface Line {
  text: string;
  // The cursor is before the character at this index.
  caret: number;
  caps: boolean;
  // Shift, held for the next key (on a touch screen it is tapped first).
  shift: boolean;
}

export const lineOf = (text: string, caret = text.length): Line => ({ text, caret, caps: false, shift: false });

// One key pressed on the line.
export function strike(l: Line, keyId: string, shiftHeld = l.shift): Line {
  const k = keyOf(keyId);
  if (!k) return l;
  const un = { ...l, shift: false };
  switch (k.name) {
    case 'Shift': return { ...l, shift: !l.shift };
    case 'Caps Lock': return { ...un, caps: !l.caps };
    case 'Backspace': return l.caret === 0 ? un : { ...un, text: l.text.slice(0, l.caret - 1) + l.text.slice(l.caret), caret: l.caret - 1 };
    case 'Delete': return { ...un, text: l.text.slice(0, l.caret) + l.text.slice(l.caret + 1) };
    case 'Left arrow': return { ...un, caret: Math.max(0, l.caret - 1) };
    case 'Right arrow': return { ...un, caret: Math.min(l.text.length, l.caret + 1) };
    case 'Home': return { ...un, caret: 0 };
    case 'End': return { ...un, caret: l.text.length };
  }
  let c: string | undefined;
  if (k.group === 'numeric') c = /^Num[0-9.+\-*/]$/.test(k.id) ? k.label : undefined;
  else if (k.char !== undefined) {
    const letter = /^[a-z]$/.test(k.char);
    // Caps Lock turns letters only; Shift turns it back, and gives the upper sign of other keys.
    c = letter ? (l.caps !== shiftHeld ? k.char.toUpperCase() : k.char) : shiftHeld ? k.shift : k.char;
  }
  if (c === undefined || l.text.length >= 40) return un;
  return { ...un, text: l.text.slice(0, l.caret) + c + l.text.slice(l.caret), caret: l.caret + 1 };
}

// A character typed as it is (from a real keyboard, which has already applied Shift and Caps Lock).
export function insert(l: Line, c: string): Line {
  if (c.length !== 1 || l.text.length >= 40) return l;
  return { ...l, shift: false, text: l.text.slice(0, l.caret) + c + l.text.slice(l.caret), caret: l.caret + 1 };
}

const reads = (text: string) => ({ says: `The line reads: ${text}`, met: (l: Line) => l.text === text });

export const lineTasks: readonly LabTask<Line>[] = [
  {
    id: 'backspace', title: 'Backspace',
    ask: 'The cursor is just after the extra "p". Remove it, so that the word is "computer".',
    start: () => lineOf('compputer', 5), conditions: [reads('computer')],
    how: ['Backspace removes the character to the left of the cursor.', 'Press Backspace once.'],
  },
  {
    id: 'delete', title: 'Delete',
    ask: 'The cursor is just before the extra "s". Remove it, so that the word is "mouse".',
    start: () => lineOf('mousse', 3), conditions: [reads('mouse')],
    how: ['Delete removes the character to the right of the cursor.', 'Press Delete once. (Backspace here would take the "u".)'],
  },
  {
    id: 'shift', title: 'Shift',
    ask: 'Type the name of the city: Lagos',
    start: () => lineOf(''), conditions: [reads('Lagos')],
    how: ['For one capital, hold Shift and press the letter. On the drawn keyboard, tap Shift, then the letter.', 'Then type the rest without Shift.'],
  },
  {
    id: 'caps', title: 'Caps Lock',
    ask: 'Type WAEC 2026 in capitals, and leave Caps Lock off afterwards.',
    start: () => lineOf(''), conditions: [reads('WAEC 2026'), { says: 'Caps Lock is off', met: (l) => !l.caps }],
    how: ['Press Caps Lock once: its light comes on, and every letter is a capital.', 'Caps Lock does not change the digit keys.', 'Press Caps Lock again to turn it off.'],
  },
  {
    id: 'correct', title: 'Correct a word',
    ask: 'The word is misspelt. Make it "receive".',
    start: () => lineOf('recieve'), conditions: [reads('receive')],
    how: ['Move the cursor with the left and right arrows: they do not remove anything.', 'Remove the two wrong letters with Backspace or Delete, and type them in the right order.'],
  },
];

export const lineCheck: LabTask<Line> = {
  id: 'check-line', title: 'The keyboard',
  ask: 'The line should read "Dear Sir," exactly. Correct it.',
  start: () => lineOf('dear  Sirr'), conditions: [reads('Dear Sir,')], how: [],
};
