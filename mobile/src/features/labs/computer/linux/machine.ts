// Copied from web/src/complabs/linux/machine.ts; keep the two in step.
// The lab's whole computer: one Ubuntu machine whose file system, terminal,
// desktop, settings, accounts and software are all one state, so a file
// made in the terminal is there in Files, an app installed in a terminal
// is in the app grid, and every task is checked from what the machine is
// left like (tasks.ts). The desktop is GNOME as Ubuntu 24.04 sets it up:
// the top bar with Activities, the dock on the left, the app grid, windows
// and workspaces. No React here.

import { build, lookup, type FS, type Seed } from './fs';
import { standard, type Pkgs } from './packages';

export type AppId = 'files' | 'terminal' | 'editor' | 'settings' | 'software' | `app:${string}`;

export const appNames: Record<Exclude<AppId, `app:${string}`>, string> = {
  files: 'Files', terminal: 'Terminal', editor: 'Text Editor', settings: 'Settings', software: 'Software',
};
export const appName = (a: AppId) => (a.startsWith('app:') ? a.slice(4) : appNames[a as keyof typeof appNames]);

export interface Win {
  id: number;
  app: AppId;
  // The workspace it is on, from 0.
  ws: number;
  max: boolean;
  // Minimised: still open, not shown until chosen again.
  min: boolean;
}

export interface Desk {
  // What fills the screen over the windows: nothing, the Activities
  // overview, or the app grid.
  view: 'desktop' | 'overview' | 'apps';
  search: string;
  wins: readonly Win[];
  // The window in front, if any.
  focus: number | null;
  ws: number;
  // The apps pinned to the dock, in order.
  dock: readonly AppId[];
  nextWin: number;
}

export interface Account {
  username: string;
  name: string;
  admin: boolean;
  // Held as typed: this is a lab, and the task needs to see it was set.
  password: string | null;
}

export interface Settings {
  style: 'light' | 'dark';
  dockAutohide: boolean;
  dockPosition: 'left' | 'bottom' | 'right';
  // Minutes until the screen blanks (0: never), whether it then locks
  // itself, and how long after blanking (0: as soon as the screen turns off).
  blankMinutes: number;
  autoLock: boolean;
  lockDelayMinutes: number;
  clock24: boolean;
  autoTime: boolean;
}

// One line on the terminal's screen. `spans` colours an ls listing.
export interface Line { text: string; kind?: 'in' | 'err' | 'note'; spans?: readonly { text: string; kind?: 'dir' | 'exe' }[] }

// What the terminal waits for after asking: a password, a yes or no, the
// next answer of passwd. `then` is the rest of the command line, to run
// once the answer is in.
export type Asking =
  | { kind: 'sudo'; step: Step; tries: number; then: readonly Step[] }
  | { kind: 'confirm'; act: Confirmable; asRoot: boolean; then: readonly Step[] }
  | { kind: 'choose'; ids: readonly string[]; then: readonly Step[] }
  | { kind: 'passwd'; stage: 'current' | 'new' | 'again'; typed: string; then: readonly Step[] }
  | { kind: 'su'; then: readonly Step[] };

export type Confirmable =
  | { op: 'apt-install'; ids: readonly string[] }
  | { op: 'apt-remove'; ids: readonly string[] }
  | { op: 'apt-upgrade' }
  | { op: 'flatpak-ref'; id: string }
  | { op: 'flatpak-install'; id: string }
  | { op: 'flatpak-uninstall'; id: string }
  | { op: 'rm'; paths: readonly string[]; recursive: boolean; force: boolean };

export interface Redirect { path: string; append: boolean }
// A word of a command line; `glob` when it has an unquoted * or ?, to be
// matched against file names when the command runs.
export interface Word { text: string; glob: boolean }
// One command of a line: run always (after ;) or only after one that
// worked (after &&). `piped` is what came after a |, kept to be refused.
export interface Step { words: readonly Word[]; redirect: Redirect | null; when: 'always' | 'ok'; piped: readonly string[] }

export interface Shell {
  cwd: string;
  // Where `cd -` goes back to.
  oldCwd: string;
  history: readonly string[];
  screen: readonly Line[];
  asking: Asking | null;
  // sudo asks for the password once, then not again for a while.
  sudoOk: boolean;
  // nano or man, when one has the terminal.
  nano: { path: string; text: string; saved: string; asking: boolean; said: string } | null;
  man: { page: string } | null;
  // Whether the last command worked, for &&.
  ok: boolean;
}

// What a careful user does not do, recorded when done: a downloaded
// script run, a package from a stranger installed, a command from the
// internet pasted in.
export type Threat = 'script' | 'stranger-deb' | 'pasted' | 'root-delete';

export interface Machine {
  fs: FS;
  user: string;
  users: readonly Account[];
  sh: Shell;
  desk: Desk;
  settings: Settings;
  pkgs: Pkgs;
  // The folder open in Files, and whether hidden files are shown there.
  files: { at: string; hidden: boolean };
  locked: boolean;
  // Restarts since the task began.
  restarts: number;
  fallen: readonly Threat[];
  // A box for an answer, when the task asks to find something out.
  answer: string | null;
  quiz: Quiz | null;
  // The lab's clock, in minutes, for file times.
  now: number;
}

export interface Question {
  id: string;
  ask: string;
  options: readonly string[];
  right: string;
  // Why the right answer is right, shown after marking in practice.
  why: string;
}
export interface Quiz { questions: readonly Question[]; chosen: Readonly<Record<string, string>> }

export const HOST = 'school-pc';
export const homeOf = (user: string) => (user === 'root' ? '/root' : `/home/${user}`);

// The release text on every Ubuntu 24.04 computer: what distribution
// this is, and the one it is built from (ID_LIKE).
export const OS_RELEASE = `PRETTY_NAME="Ubuntu 24.04.1 LTS"
NAME="Ubuntu"
VERSION_ID="24.04"
VERSION="24.04.1 LTS (Noble Numbat)"
VERSION_CODENAME=noble
ID=ubuntu
ID_LIKE=debian
HOME_URL="https://www.ubuntu.com/"
SUPPORT_URL="https://help.ubuntu.com/"
UBUNTU_CODENAME=noble
`;

const homeSeed = (extra: Seed = {}): Seed => ({
  '@': 'ada 750',
  Desktop: {}, Documents: {}, Downloads: {}, Music: {}, Pictures: {}, Public: {}, Templates: {}, Videos: {},
  '.bashrc': '# ~/.bashrc: executed by bash(1) for non-login shells.\n',
  '.profile': '# ~/.profile: executed by the command interpreter for login shells.\n',
  '.local': { share: { Trash: { files: {} } } },
  ...extra,
});

// The computer before any task changes it, with what a task adds in Ada's
// home folder (`home`) and on the USB drive (`usb`).
export function seedFs(home: Seed = {}, usb: Seed | null = null): FS {
  const merged = homeSeed();
  for (const [k, v] of Object.entries(home)) {
    const was = merged[k];
    merged[k] = typeof v === 'object' && typeof was === 'object' ? { ...was, ...v } : v;
  }
  const seed: Seed = {
    bin: { '@': 'root 755' }, boot: { '@': 'root 755' },
    etc: { '@': 'root 755', 'os-release': OS_RELEASE, hostname: `${HOST}\n`, shadow: 'root:*:19800:0:99999:7:::\nada:$y$j9T$…:19800:0:99999:7:::\n', 'shadow@': 'root 640' },
    home: { '@': 'root 755', ada: merged },
    media: { '@': 'root 755', ada: usb ? { '@': 'ada 750', 'USB-DRIVE': usb } : { '@': 'ada 750' } },
    opt: { '@': 'root 755' },
    root: { '@': 'root 700' },
    tmp: { '@': 'root 777' },
    usr: { '@': 'root 755', bin: {}, share: {} },
    var: { '@': 'root 755', log: {} },
  };
  // Everything on the computer was last changed five days before the
  // lab's clock starts, so what a task makes stands out in ls -l.
  return build(seed, SEEDED);
}

export const SEEDED = -5 * 1440 + 14 * 60 + 5;

export const ADA: Account = { username: 'ada', name: 'Ada Obi', admin: true, password: 'Kola-Nut-42' };

export function newShell(cwd = '/home/ada'): Shell {
  return { cwd, oldCwd: cwd, history: [], screen: [], asking: null, sudoOk: false, nano: null, man: null, ok: true };
}

export const defaultSettings: Settings = {
  style: 'light', dockAutohide: false, dockPosition: 'left', blankMinutes: 5, autoLock: true, lockDelayMinutes: 0, clock24: false, autoTime: true,
};

const UBUNTU_DOCK: readonly AppId[] = ['files', 'software', 'editor', 'settings'];

export interface Start {
  home?: Seed;
  usb?: Seed;
  // The apps open at the start, the first in front.
  open?: readonly AppId[];
  settings?: Partial<Settings>;
  users?: readonly Account[];
  running?: string;
  pkgs?: (p: Pkgs) => Pkgs;
  cwd?: string;
  answer?: boolean;
  quiz?: readonly Question[];
}

export function machineOf(s: Start = {}): Machine {
  let desk: Desk = { view: 'desktop', search: '', wins: [], focus: null, ws: 0, dock: UBUNTU_DOCK, nextWin: 1 };
  for (const a of [...(s.open ?? [])].reverse()) desk = openApp(desk, a);
  const pkgs = standard(s.running ?? '6.8.0-45-generic');
  return {
    fs: seedFs(s.home, s.usb ?? null), user: 'ada', users: s.users ?? [ADA], sh: newShell(s.cwd), desk,
    settings: { ...defaultSettings, ...s.settings }, pkgs: s.pkgs ? s.pkgs(pkgs) : pkgs,
    files: { at: '/home/ada', hidden: false }, locked: false, restarts: 0, fallen: [],
    answer: s.answer ? '' : null, quiz: s.quiz ? { questions: s.quiz, chosen: {} } : null, now: 9 * 60,
  };
}

// --- The desktop ------------------------------------------------------------

export const winOf = (d: Desk, app: AppId) => d.wins.find((w) => w.app === app);
export const front = (d: Desk): Win | undefined => d.wins.find((w) => w.id === d.focus);

// GNOME keeps one empty workspace after the last one in use; one emptied
// in the middle goes, and the windows after it move down one.
export function workspaces(d: Desk): number {
  const used = d.wins.reduce((m, w) => Math.max(m, w.ws), -1);
  return Math.max(used + 2, d.ws + 1);
}

function tidy(d: Desk): Desk {
  const used = new Set(d.wins.map((w) => w.ws));
  const last = Math.max(-1, ...used);
  const keep = (i: number) => used.has(i) || i === d.ws;
  const shift = (i: number) => Array.from({ length: i }, (_, k) => k).filter((k) => !keep(k) && k < last).length;
  return { ...d, wins: d.wins.map((w) => ({ ...w, ws: w.ws - shift(w.ws) })), ws: d.ws - shift(d.ws) };
}

// An app opened: a running one is brought to the front on its own
// workspace (these apps have one window each), a closed one opens on this
// workspace. Either way the overview closes.
export function openApp(d: Desk, app: AppId): Desk {
  const was = winOf(d, app);
  if (was) return { ...d, view: 'desktop', search: '', ws: was.ws, focus: was.id, wins: d.wins.map((w) => (w.id === was.id ? { ...w, min: false } : w)) };
  const w: Win = { id: d.nextWin, app, ws: d.ws, max: false, min: false };
  return { ...d, view: 'desktop', search: '', wins: [...d.wins, w], focus: w.id, nextWin: d.nextWin + 1 };
}

export function focusWin(d: Desk, id: number): Desk {
  const w = d.wins.find((x) => x.id === id);
  if (!w) return d;
  return { ...d, view: 'desktop', ws: w.ws, focus: id, wins: d.wins.map((x) => (x.id === id ? { ...x, min: false } : x)) };
}

// The window in front on this workspace after one is closed or minimised.
function nextFocus(d: Desk, gone: number): number | null {
  const left = d.wins.filter((w) => w.id !== gone && w.ws === d.ws && !w.min);
  return left.length ? (left[left.length - 1] as Win).id : null;
}

export function closeWin(d: Desk, id: number): Desk {
  const after = { ...d, focus: d.focus === id ? nextFocus(d, id) : d.focus, wins: d.wins.filter((w) => w.id !== id) };
  return tidy(after);
}

export const minimise = (d: Desk, id: number): Desk => ({ ...d, focus: d.focus === id ? nextFocus(d, id) : d.focus, wins: d.wins.map((w) => (w.id === id ? { ...w, min: true } : w)) });
export const toggleMax = (d: Desk, id: number): Desk => ({ ...d, wins: d.wins.map((w) => (w.id === id ? { ...w, max: !w.max } : w)) });

export function goWorkspace(d: Desk, ws: number): Desk {
  const to = Math.max(0, Math.min(ws, workspaces(d) - 1));
  const here = d.wins.filter((w) => w.ws === to && !w.min);
  return tidy({ ...d, ws: to, focus: here.length ? (here[here.length - 1] as Win).id : null });
}

// A window sent to another workspace goes with the view, as Super+Shift+
// Page Down does: the learner sees where it went.
export function moveToWorkspace(d: Desk, id: number, ws: number): Desk {
  const to = Math.max(0, Math.min(ws, workspaces(d) - 1));
  return tidy({ ...d, ws: to, focus: id, wins: d.wins.map((w) => (w.id === id ? { ...w, ws: to, min: false } : w)) });
}

export const pin = (d: Desk, app: AppId): Desk => (d.dock.includes(app) ? d : { ...d, dock: [...d.dock, app] });
export const unpin = (d: Desk, app: AppId): Desk => ({ ...d, dock: d.dock.filter((a) => a !== app) });

export const showView = (d: Desk, view: Desk['view']): Desk => ({ ...d, view, search: view === 'desktop' ? '' : d.search });

// --- Accounts ---------------------------------------------------------------

// A username as Ubuntu takes it: small letters, digits, - and _, starting
// with a letter, at most 32 characters.
export function usernameProblem(u: string, users: readonly Account[]): string | null {
  if (u === '') return 'Enter a username';
  if (!/^[a-z][-a-z0-9_]*$/.test(u)) return 'The username should only consist of lower case letters from a-z, digits and the following characters: - _';
  if (u.length > 32) return 'The username is too long';
  if (u === 'root' || users.some((x) => x.username === u)) return 'Sorry, that user name isn’t available. Please try another.';
  return null;
}

// The password checks Settings makes before it will add an account.
export function passwordProblem(p: string, again: string, username: string): string | null {
  if (p.length < 8) return 'The password is too short';
  if (p.toLowerCase().includes(username.toLowerCase()) && username !== '') return 'The password contains the user name in some form';
  if (p !== again) return 'The passwords do not match';
  return null;
}

// "Tunde Bello" becomes "tunde", as Settings offers it.
export const suggestUsername = (name: string) => (name.trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '');

// A new account comes with its own home folder that others cannot open.
export function addUser(m: Machine, a: Account): Machine {
  const home = `/home/${a.username}`;
  if (lookup(m.fs, home)) return { ...m, users: [...m.users, a] };
  const homeDir = lookup(m.fs, '/home');
  if (!homeDir) return m;
  const id = m.fs.next;
  const dirs = ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos'];
  const items = { ...m.fs.items, [id]: { id, parent: homeDir.id, name: a.username, kind: 'dir' as const, owner: a.username, mode: 0o750, mtime: m.now } };
  dirs.forEach((name, i) => { items[id + 1 + i] = { id: id + 1 + i, parent: id, name, kind: 'dir', owner: a.username, mode: 0o755, mtime: m.now }; });
  return { ...m, users: [...m.users, a], fs: { ...m.fs, items, next: id + 1 + dirs.length } };
}

export function removeUser(m: Machine, username: string): Machine {
  return { ...m, users: m.users.filter((u) => u.username !== username) };
}

export const groupsOf = (a: Account) => (a.admin ? [a.username, 'adm', 'cdrom', 'sudo', 'dip', 'plugdev', 'users', 'lpadmin'] : [a.username, 'users']);

// --- Power ------------------------------------------------------------------

// A restart closes every window, starts a fresh terminal and runs the
// newest kernel installed.
export function restart(m: Machine, kernel: string): Machine {
  return {
    ...m, sh: newShell(), desk: { ...m.desk, wins: [], focus: null, ws: 0, view: 'desktop', search: '' },
    pkgs: { ...m.pkgs, running: kernel }, locked: false, restarts: m.restarts + 1, files: { ...m.files, at: homeOf(m.user) },
  };
}
