// Copied from web/src/complabs/basics/typing.ts; keep the two in step.
// Touch typing: which finger strikes each key, the drills, and how speed
// and accuracy are worked out. No React here.

export type Finger = 'left little' | 'left ring' | 'left middle' | 'left index' | 'right index' | 'right middle' | 'right ring' | 'right little' | 'thumb';

const columns: readonly (readonly [string, Finger])[] = [
  ['`1qaz', 'left little'], ['2wsx', 'left ring'], ['3edc', 'left middle'], ['4rfv5tgb', 'left index'],
  ['6yhn7ujm', 'right index'], ['8ik,', 'right middle'], ['9ol.', 'right ring'], ['0p;/-[\'=]\\', 'right little'], [' ', 'thumb'],
];
const shiftedOf: Record<string, string> = { '!': '1', '?': '/', ':': ';', '"': '\'', '(': '9', ')': '0', '_': '-', '+': '=' };

// The finger that strikes a character, on the standard (QWERTY) keyboard.
export function fingerOf(char: string): Finger | undefined {
  const c = shiftedOf[char] ?? char.toLowerCase();
  return columns.find(([keys]) => keys.includes(c))?.[1];
}

// The home keys: where the eight fingers rest.
export const homeKeys = ['a', 's', 'd', 'f', 'j', 'k', 'l', ';'] as const;

// The nine fingers in the order they lie on the keyboard, left to right,
// each with the home key it rests on (the thumbs share the space bar).
export const fingers: readonly { finger: Finger; home: string }[] = [
  { finger: 'left little', home: 'a' }, { finger: 'left ring', home: 's' }, { finger: 'left middle', home: 'd' }, { finger: 'left index', home: 'f' },
  { finger: 'right index', home: 'j' }, { finger: 'right middle', home: 'k' }, { finger: 'right ring', home: 'l' }, { finger: 'right little', home: ';' },
  { finger: 'thumb', home: ' ' },
];

// The keys at either edge of the letters that the little fingers also
// work, by their id on the drawn keyboard (keys.ts).
const edgeKeys: Record<string, Finger> = {
  Tab: 'left little', 'Caps Lock': 'left little', ShiftLeft: 'left little',
  Backspace: 'right little', Enter: 'right little', ShiftRight: 'right little',
};

// The finger that strikes a key on the drawn keyboard, by the key's id and
// what it types; undefined for the keys touch typing leaves alone (Ctrl,
// the arrows, the keypad and so on).
export function fingerOfKey(key: { id: string; char?: string }): Finger | undefined {
  return edgeKeys[key.id] ?? (key.char === undefined ? undefined : fingerOf(key.char));
}

// The first exercise, before any drill: fingers on the home row, then F
// and then J pressed without looking. Each key pressed is taken in turn;
// a wrong one is named, with the finger that pressed it, and the learner
// tries the same key again.
export type HomeTry = { want: 'f' | 'j' | null; last: { char: string; right: boolean } | null };
export const homeTry: HomeTry = { want: 'f', last: null };

export function pressHome(t: HomeTry, char: string): HomeTry {
  if (t.want === null) return t;
  const c = char.toLowerCase();
  if (c !== t.want) return { ...t, last: { char: c, right: false } };
  return { want: t.want === 'f' ? 'j' : null, last: { char: c, right: true } };
}

export interface Drill { id: string; name: string; note: string; text: string }

export const drills: readonly Drill[] = [
  { id: 'home', name: 'Home row', note: 'Rest your fingers on A S D F and J K L ; with both thumbs over the space bar. F and J have a small ridge so they can be found without looking.', text: 'asdf jkl; asdf jkl; fj dk sl a; fjdk sla; a sad lad; a flask falls' },
  { id: 'top', name: 'Top row', note: 'Each finger reaches up from its home key and comes back. Keep your eyes on the screen, not on your hands.', text: 'we were quiet; your power; top row type writer; you are our pupil' },
  { id: 'bottom', name: 'Bottom row', note: 'Each finger reaches down from its home key and comes back.', text: 'zinc box, a van came; mix cabs, calm men; bananas, max, can.' },
  { id: 'words', name: 'Words', note: 'Whole words, with capitals: hold Shift with the little finger of the other hand.', text: 'The mouse and the keyboard are input devices. A printer is an output device.' },
];

// Passages not met in the drills, for the mastery check.
export const passages: readonly string[] = [
  'A computer accepts data, processes it and gives out information. It works at high speed and it does not get tired.',
  'Save your work often. When you finish, close every program and shut the computer down from the Start menu.',
  'The system unit holds the processor, the memory and the hard disk. The monitor shows what the computer is doing.',
  'Keep food and drink away from the computer room. Dust, heat and liquids all damage a computer over time.',
];

export const WPM_NEEDED = 20;
export const ACCURACY_NEEDED = 95;

export interface Typing {
  target: string;
  typed: string;
  // Every character key struck, and how many of them were wrong when struck.
  strokes: number;
  errors: number;
  // When the first key was struck and the last character typed (milliseconds).
  started: number | null;
  ended: number | null;
}

export const typingOf = (target: string): Typing => ({ target, typed: '', strokes: 0, errors: 0, started: null, ended: null });

// What was in the box is now `value`. Characters added are strokes, each
// right or wrong for its place; a wrong one stays counted when it is
// rubbed out and typed again, so accuracy is of the fingers, not of the result.
export function typedTo(t: Typing, value: string, now: number): Typing {
  if (t.ended !== null) return t;
  const next = value.slice(0, t.target.length);
  let { strokes, errors } = t;
  // What is new: everything after the part the old and new text share.
  let same = 0;
  while (same < t.typed.length && same < next.length && t.typed[same] === next[same]) same++;
  for (let i = same; i < next.length; i++) {
    strokes++;
    if (next[i] !== t.target[i]) errors++;
  }
  const started = t.started ?? (next.length > 0 ? now : null);
  return { ...t, typed: next, strokes, errors, started, ended: next.length >= t.target.length ? now : null };
}

export interface Score { wpm: number; accuracy: number; seconds: number; wrong: number }

// Speed is net words a minute: the characters that are right, five to a
// word, over the time taken. Accuracy is the share of key strokes that were right.
export function score(t: Typing, now: number): Score {
  const ms = t.started === null ? 0 : (t.ended ?? now) - t.started;
  const correct = [...t.typed].filter((c, i) => c === t.target[i]).length;
  const minutes = ms / 60000;
  return {
    wpm: minutes > 0 ? Math.round(correct / 5 / minutes) : 0,
    accuracy: t.strokes === 0 ? 100 : Math.round(((t.strokes - t.errors) / t.strokes) * 100),
    seconds: Math.round(ms / 1000),
    wrong: t.typed.length - correct,
  };
}

export const fastEnough = (s: Score) => s.wpm >= WPM_NEEDED && s.accuracy >= ACCURACY_NEEDED;
