// Copied from web/src/complabs/basics/desk.ts; keep the two in step.
// A small desktop that behaves as Windows does, since that is what school
// computer rooms have: icons that are selected by a click and opened by a
// double-click, a menu on the right button, dragging, windows that are
// minimised, maximised, restored and closed, a taskbar, a Start menu and a
// proper shut down. Every operation returns a new desktop. No React here.

import type { LabTask } from '../task';

export type AppId = 'notes' | 'calculator' | 'paint';
export const appName: Record<AppId, string> = { notes: 'Notes', calculator: 'Calculator', paint: 'Paint' };

export interface Item {
  id: string;
  name: string;
  kind: 'app' | 'file' | 'folder' | 'bin';
  app?: AppId;
  // Where it is: on the desktop, inside a folder (its id), or in the Recycle Bin.
  at: string;
}

export interface Win {
  app: AppId;
  state: 'normal' | 'max' | 'min';
  // Notes only: what is typed, and whether it has been saved since.
  text: string;
  unsaved: boolean;
}

export interface Desk {
  items: readonly Item[];
  // Open windows, the one in front last.
  windows: readonly Win[];
  selected: string | null;
  // The right-button menu, and the item it is for.
  menu: string | null;
  start: boolean;
  // A question the computer is asking, which must be answered first.
  asks: null | { kind: 'close'; app: AppId } | { kind: 'shutdown' };
  power: 'on' | 'off' | 'restarted' | 'asleep' | 'cut';
  // Work that was thrown away, by name.
  lost: readonly string[];
}

const icons: readonly Item[] = [
  { id: 'notes', name: 'Notes', kind: 'app', app: 'notes', at: 'desktop' },
  { id: 'calculator', name: 'Calculator', kind: 'app', app: 'calculator', at: 'desktop' },
  { id: 'paint', name: 'Paint', kind: 'app', app: 'paint', at: 'desktop' },
  { id: 'pictures', name: 'Pictures', kind: 'folder', at: 'desktop' },
  { id: 'photo', name: 'Class photo.jpg', kind: 'file', at: 'desktop' },
  { id: 'old', name: 'Old timetable.docx', kind: 'file', at: 'desktop' },
  { id: 'bin', name: 'Recycle Bin', kind: 'bin', at: 'desktop' },
];

export function freshDesk(open: readonly Partial<Win>[] = []): Desk {
  return {
    items: icons, selected: null, menu: null, start: false, asks: null, power: 'on', lost: [],
    windows: open.map((w) => ({ app: 'notes', state: 'normal', text: '', unsaved: false, ...w })),
  };
}

const running = (d: Desk) => d.power === 'on' && d.asks === null;
const calm = (d: Desk): Desk => ({ ...d, menu: null, start: false });

export const windowOf = (d: Desk, app: AppId) => d.windows.find((w) => w.app === app);
// The window in front: the last one that is not minimised.
export const activeWindow = (d: Desk) => [...d.windows].reverse().find((w) => w.state !== 'min');
export const itemOf = (d: Desk, id: string) => d.items.find((i) => i.id === id);
export const on = (d: Desk, place: string) => d.items.filter((i) => i.at === place);

// One click: the icon is selected, and nothing is opened.
export function select(d: Desk, id: string | null): Desk {
  if (!running(d)) return d;
  return { ...calm(d), selected: id };
}

function front(d: Desk, app: AppId, change: (w: Win) => Win = (w) => w): Desk {
  const w = windowOf(d, app);
  if (!w) return d;
  return { ...d, windows: [...d.windows.filter((x) => x.app !== app), change(w)] };
}

// Start a program, or bring its window to the front if it is already open.
export function launch(d: Desk, app: AppId): Desk {
  if (!running(d)) return d;
  const c = calm(d);
  if (windowOf(c, app)) return front(c, app, (w) => (w.state === 'min' ? { ...w, state: 'normal' } : w));
  return { ...c, windows: [...c.windows, { app, state: 'normal', text: '', unsaved: false }] };
}

// A double-click (or Enter): a program starts. Files and folders say what they are; they are opened in the Files and folders lab.
export function open(d: Desk, id: string): Desk {
  const item = itemOf(d, id);
  if (!running(d) || !item || item.at === 'bin') return d;
  return item.app ? { ...launch(d, item.app), selected: id } : { ...calm(d), selected: id };
}

// The right button: a menu of what can be done with the item under the pointer.
export function menuFor(d: Desk, id: string): Desk {
  if (!running(d) || !itemOf(d, id)) return d;
  return { ...d, start: false, selected: id, menu: id };
}

export const canDelete = (i: Item) => i.kind === 'file' || i.kind === 'folder';

// Delete: to the Recycle Bin, with anything inside it.
export function remove(d: Desk, id: string): Desk {
  const item = itemOf(d, id);
  if (!running(d) || !item || !canDelete(item) || item.at === 'bin') return calm(d);
  return { ...calm(d), selected: null, items: d.items.map((i) => (i.id === id ? { ...i, at: 'bin' } : i)) };
}

// Dragging an item and letting go over another: into a folder, or into the bin.
export function drop(d: Desk, id: string, onto: string): Desk {
  const item = itemOf(d, id);
  const target = itemOf(d, onto);
  if (!running(d) || !item || !target || id === onto || item.at !== 'desktop') return d;
  if (target.kind === 'bin') return remove(d, id);
  if (target.kind === 'folder' && item.kind === 'file') return { ...calm(d), selected: null, items: d.items.map((i) => (i.id === id ? { ...i, at: onto } : i)) };
  return d;
}

export function minimise(d: Desk, app: AppId): Desk {
  if (!running(d) || !windowOf(d, app)) return d;
  return { ...calm(d), windows: d.windows.map((w) => (w.app === app ? { ...w, state: 'min' } : w)) };
}

// The middle button: maximise, or restore down when it already fills the screen.
export function maximise(d: Desk, app: AppId): Desk {
  if (!running(d)) return d;
  return front(calm(d), app, (w) => ({ ...w, state: w.state === 'max' ? 'normal' : 'max' }));
}

// A click on a window brings it to the front.
export function focus(d: Desk, app: AppId): Desk {
  if (!running(d)) return d;
  return front(calm(d), app);
}

// A window's button on the taskbar: brings it to the front; restores it if
// it was minimised; minimises it if it was already in front.
export function taskbar(d: Desk, app: AppId): Desk {
  const w = windowOf(d, app);
  if (!running(d) || !w) return d;
  if (w.state === 'min') return front(calm(d), app, (x) => ({ ...x, state: 'normal' }));
  return activeWindow(d)?.app === app ? minimise(d, app) : focus(d, app);
}

// Alt + Tab: the next window comes to the front.
export function switchWindow(d: Desk): Desk {
  if (!running(d) || d.windows.length < 2) return d;
  const first = d.windows[0] as Win;
  return front(calm(d), first.app, (w) => (w.state === 'min' ? { ...w, state: 'normal' } : w));
}

export function type(d: Desk, text: string): Desk {
  if (!running(d)) return d;
  return { ...d, windows: d.windows.map((w) => (w.app === 'notes' ? { ...w, text, unsaved: true } : w)) };
}

export function save(d: Desk, app: AppId): Desk {
  if (d.power !== 'on') return d;
  return { ...d, windows: d.windows.map((w) => (w.app === app ? { ...w, unsaved: false } : w)) };
}

// The X: the window closes, unless it holds unsaved work, when it asks first.
export function close(d: Desk, app: AppId): Desk {
  const w = windowOf(d, app);
  if (!running(d) || !w) return d;
  if (w.unsaved) return { ...front(calm(d), app, (x) => (x.state === 'min' ? { ...x, state: 'normal' } : x)), asks: { kind: 'close', app } };
  return { ...calm(d), windows: d.windows.filter((x) => x.app !== app) };
}

export function toggleStart(d: Desk): Desk {
  if (!running(d)) return d;
  return { ...d, menu: null, start: !d.start };
}

const unsavedOf = (d: Desk) => d.windows.filter((w) => w.unsaved).map((w) => appName[w.app]);

// Start, Power: shut down, restart or sleep. Shutting down or restarting
// with unsaved work asks first, as Windows does.
export function power(d: Desk, how: 'off' | 'restarted' | 'asleep'): Desk {
  if (!running(d)) return d;
  if (how === 'asleep') return { ...calm(d), power: 'asleep' };
  if (unsavedOf(d).length > 0) return { ...calm(d), asks: { kind: 'shutdown' } };
  return { ...calm(d), windows: [], selected: null, power: how };
}

export type Answer = 'save' | 'discard' | 'cancel';

// The answer to what the computer asked.
export function answer(d: Desk, a: Answer): Desk {
  if (!d.asks || d.power !== 'on') return d;
  const asked = d.asks;
  const next = { ...d, asks: null };
  if (a === 'cancel') return next;
  if (asked.kind === 'close') {
    if (a === 'save') return close(save(next, asked.app), asked.app);
    return { ...next, lost: [...d.lost, appName[asked.app]], windows: d.windows.filter((w) => w.app !== asked.app) };
  }
  // Shut down anyway: whatever was not saved is gone.
  if (a === 'discard') return { ...next, lost: [...d.lost, ...unsavedOf(d)], windows: [], power: 'off' };
  return next;
}

// The power button held down (or the plug pulled): the power is cut at
// once. Nothing is closed and nothing is saved.
export function cutPower(d: Desk): Desk {
  if (d.power === 'off' || d.power === 'cut' || d.power === 'restarted') return d;
  return { ...calm(d), asks: null, lost: [...d.lost, ...unsavedOf(d)], windows: [], power: 'cut' };
}

// Switched on again, or woken from sleep.
export function wake(d: Desk): Desk {
  return d.power === 'on' ? d : { ...d, power: 'on' };
}

// ------------------------------------------------------------------ tasks

type C = { says: string; met: (d: Desk) => boolean };
const isOpen = (app: AppId, state?: Win['state']): C => ({
  says: state === 'max' ? `${appName[app]} is open and maximised` : state === 'min' ? `${appName[app]} is minimised: on the taskbar, not on the screen`
    : state === 'normal' ? `${appName[app]} is open at its ordinary size` : `${appName[app]} is open`,
  met: (d) => { const w = windowOf(d, app); return w !== undefined && (state === undefined || w.state === state); },
});
const closed = (app: AppId): C => ({ says: `${appName[app]} is closed`, met: (d) => !windowOf(d, app) });
const inFront = (app: AppId): C => ({ says: `${appName[app]} is the window in front`, met: (d) => activeWindow(d)?.app === app });
const nothingLost: C = { says: 'No work was lost', met: (d) => d.lost.length === 0 };
const shutDown: C = { says: 'The computer was shut down from the Start menu', met: (d) => d.power === 'off' };
const placed = (id: string, at: string, says: string): C => ({ says, met: (d) => itemOf(d, id)?.at === at });

export const deskTasks: readonly LabTask<Desk>[] = [
  {
    id: 'click', title: 'Click',
    ask: 'Select the Paint icon without opening it.',
    start: () => freshDesk(),
    conditions: [{ says: 'Paint is selected (highlighted)', met: (d) => d.selected === 'paint' }, closed('paint')],
    how: ['Point at the Paint icon and press the left button once. That is a click.', 'On a touch screen, tap it once.', 'A click selects. It does not open.'],
  },
  {
    id: 'double', title: 'Double-click',
    ask: 'Open Calculator from its icon on the desktop.',
    start: () => freshDesk(),
    conditions: [isOpen('calculator')],
    how: ['Point at the Calculator icon and press the left button twice, quickly, without moving the mouse. That is a double-click.', 'On a touch screen, tap twice quickly.', 'With the keyboard: select the icon and press Enter.'],
  },
  {
    id: 'right', title: 'Right-click',
    ask: 'Delete the file "Old timetable.docx" using the menu on the right mouse button.',
    start: () => freshDesk(),
    conditions: [placed('old', 'bin', '"Old timetable.docx" is in the Recycle Bin')],
    how: ['Point at the file and press the right button once. A menu opens, with what can be done to that item.', 'On a touch screen, press and hold the file until the menu opens.', 'Choose Delete with the left button.'],
  },
  {
    id: 'drag', title: 'Drag',
    ask: 'Put the file "Class photo.jpg" into the Pictures folder by dragging it.',
    start: () => freshDesk(),
    conditions: [placed('photo', 'pictures', '"Class photo.jpg" is in the Pictures folder')],
    how: ['Point at the file. Press the left button and keep it down.', 'Move the pointer onto the Pictures folder with the button still down: the file comes with it.', 'Let go. That is drag and drop.'],
  },
  {
    id: 'windows', title: 'Maximise and minimise',
    ask: 'Open Notes and Calculator. Make Notes fill the screen. Put Calculator away on the taskbar without closing it.',
    start: () => freshDesk(),
    conditions: [isOpen('notes', 'max'), isOpen('calculator', 'min')],
    how: ['Each window has three buttons at its top right: minimise (a line), maximise (a square) and close (a cross).', 'Maximise makes the window fill the screen; the same button then restores it.', 'Minimise takes the window off the screen. The program is still running: its button stays on the taskbar.'],
  },
  {
    id: 'switch', title: 'Switch and close',
    ask: 'Three programs are open. Bring Paint to the front, and close Calculator.',
    start: () => freshDesk([{ app: 'paint' }, { app: 'calculator' }, { app: 'notes' }]),
    conditions: [inFront('paint'), closed('calculator'), isOpen('notes')],
    how: ['Click any part of a window to bring it to the front, or click its button on the taskbar.', 'Alt + Tab on a real keyboard also goes from one open window to the next.', 'The cross at a window\'s top right closes it.'],
  },
  {
    id: 'shutdown', title: 'Shut down',
    ask: 'Notes holds an essay that has not been saved. Shut the computer down properly, losing nothing.',
    start: () => freshDesk([{ app: 'notes', text: 'My essay on the uses of computers in schools.', unsaved: true }]),
    conditions: [shutDown, nothingLost],
    how: ['Save the work first: the Save button in Notes (Ctrl + S).', 'Open the Start menu at the bottom left, choose Power, then Shut down.', 'Never switch off at the socket or hold the power button while the computer is working: unsaved work is lost and files can be damaged.'],
  },
];

export const deskPractice: readonly LabTask<Desk>[] = [
  {
    id: 'tidy', title: 'Tidy the desktop',
    ask: 'Tidy the desktop: the photograph belongs in Pictures and the old timetable is no longer wanted. Leave no program open.',
    start: () => freshDesk([{ app: 'paint', state: 'min' }]),
    conditions: [placed('photo', 'pictures', '"Class photo.jpg" is in the Pictures folder'), placed('old', 'bin', '"Old timetable.docx" is in the Recycle Bin'), { says: 'No program is open', met: (d) => d.windows.length === 0 }],
    how: ['Drag the photograph onto Pictures.', 'Drag the timetable onto the Recycle Bin, or right-click it and choose Delete.', 'A minimised program is still open: close it from its window or its taskbar button.'],
  },
  {
    id: 'two-windows', title: 'Two windows',
    ask: 'Have Notes and Paint both open at their ordinary size, with Notes in front. Calculator should not be open.',
    start: () => freshDesk([{ app: 'notes', state: 'min' }, { app: 'calculator', state: 'max' }]),
    conditions: [isOpen('notes', 'normal'), isOpen('paint', 'normal'), inFront('notes'), closed('calculator')],
    how: ['Close Calculator with its cross.', 'Restore Notes from the taskbar.', 'Open Paint, then click Notes to bring it back to the front.'],
  },
  {
    id: 'restart', title: 'End of the lesson',
    ask: 'The lesson is over. Notes holds unsaved work and Calculator is open. Shut the computer down properly, losing nothing.',
    start: () => freshDesk([{ app: 'calculator' }, { app: 'notes', text: 'Notes from the lesson on input devices.', unsaved: true }]),
    conditions: [shutDown, nothingLost],
    how: ['Save in Notes.', 'Start, Power, Shut down.'],
  },
];

export const deskCheck: readonly LabTask<Desk>[] = [
  {
    id: 'check-desk', title: 'The desktop',
    ask: 'Put "Class photo.jpg" in the Pictures folder and delete "Old timetable.docx". Then shut the computer down properly, so that nothing in Notes is lost.',
    start: () => freshDesk([{ app: 'notes', text: 'List of prefects for the new session.', unsaved: true, state: 'min' }, { app: 'paint' }]),
    conditions: [placed('photo', 'pictures', '"Class photo.jpg" is in the Pictures folder'), placed('old', 'bin', '"Old timetable.docx" is in the Recycle Bin'), shutDown, nothingLost],
    how: [],
  },
];
