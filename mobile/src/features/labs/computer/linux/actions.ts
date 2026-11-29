// Copied from web/src/complabs/linux/actions.ts; keep the two in step.
// What the desktop's programs do to the machine: Files, Settings and
// Software, the lock screen and the power menu. The screens call these and
// show the message any refusal comes with, in GNOME's words; the tests
// call them to do the tasks without a screen. Files acts as the signed-in
// user, so it meets the same permissions the terminal does.
// No React here.

import {
  baseName, can, child, chmod, copy, inTrash, lookup, mkdir, move, parentPath, pathOf, remove, restore as restoreFs, toTrash, emptyTrash as emptyFs,
  type Errno, type Node,
} from './fs';
import {
  addUser, homeOf, passwordProblem, restart, usernameProblem, type Account, type Machine, type Settings,
} from './machine';
import { install, isInstalled, kernelInstalled, uninstall, upgradeAll, type Offer } from './packages';

export type Act = { ok: true; m: Machine } | { ok: false; why: string };

const home = (m: Machine) => homeOf(m.user);

const why: Record<Errno, string> = {
  EACCES: 'You do not have the permissions necessary to change this folder.',
  EEXIST: 'A file or folder with that name already exists here.',
  ENOENT: 'It is no longer there.', ENOTDIR: 'That is not a folder.', EISDIR: 'That is a folder.',
  ENOTEMPTY: 'The folder is not empty.', EINVAL: 'You cannot move a folder into itself.',
};

// --- Files ---------------------------------------------------------------------

export function openFolder(m: Machine, path: string): Act {
  const n = lookup(m.fs, path);
  if (!n || n.kind !== 'dir') return { ok: false, why: 'The folder is no longer there.' };
  if (!can(n, m.user, 'r') || !can(n, m.user, 'x')) return { ok: false, why: `You do not have the permissions necessary to view the contents of “${n.name}”.` };
  return { ok: true, m: { ...m, files: { ...m.files, at: path } } };
}

export const showHidden = (m: Machine, on: boolean): Machine => ({ ...m, files: { ...m.files, hidden: on } });

// GNOME refuses a name with a slash, an empty one, and . and ..
export function nameProblem(name: string, kind: 'file' | 'folder' = 'folder'): string | null {
  const t = name.trim();
  if (t === '') return null;
  if (t.includes('/')) return `${kind === 'folder' ? 'Folder' : 'File'} names cannot contain “/”.`;
  if (t === '.' || t === '..') return `A ${kind} cannot be called “${t}”.`;
  return null;
}

export function newFolder(m: Machine, at: string, name: string): Act {
  const p = nameProblem(name);
  if (p) return { ok: false, why: p };
  const dir = lookup(m.fs, at);
  if (dir && child(m.fs, dir.id, name.trim())) return { ok: false, why: `The name “${name.trim()}” is already used in this location. Please use a different name.` };
  const d = mkdir(m.fs, `${at === '/' ? '' : at}/${name.trim()}`, m.user, m.now);
  return d.ok ? { ok: true, m: { ...m, fs: d.fs } } : { ok: false, why: why[d.errno] };
}

export function rename(m: Machine, id: number, name: string): Act {
  const n = m.fs.items[id];
  if (!n) return { ok: false, why: why.ENOENT };
  const t = name.trim();
  const p = nameProblem(t, n.kind === 'dir' ? 'folder' : 'file');
  if (p || t === '') return { ok: false, why: p ?? `${n.kind === 'dir' ? 'Folder' : 'File'} name cannot be empty.` };
  if (t === n.name) return { ok: true, m };
  const parent = pathOf(m.fs, n.parent as number);
  if (child(m.fs, n.parent as number, t)) return { ok: false, why: `The name “${t}” is already used in this location. Please use a different name.` };
  const d = move(m.fs, id, `${parent === '/' ? '' : parent}/${t}`, m.user);
  return d.ok ? { ok: true, m: { ...m, fs: d.fs } } : { ok: false, why: why[d.errno] };
}

// Paste: a cut item is moved, a copied one copied; a name already taken
// gets " (copy)" on a copy, as Files does, and is refused on a move.
export function paste(m: Machine, ids: readonly number[], mode: 'cut' | 'copy', into: string): Act {
  let fs = m.fs;
  for (const id of ids) {
    const n = fs.items[id];
    if (!n) continue;
    const dir = lookup(fs, into);
    if (!dir) return { ok: false, why: why.ENOENT };
    const base = `${into === '/' ? '' : into}/`;
    if (mode === 'cut') {
      if (n.parent === dir.id) continue;
      if (child(fs, dir.id, n.name)) return { ok: false, why: `There is already a ${n.kind === 'dir' ? 'folder' : 'file'} called “${n.name}” here.` };
      const d = move(fs, id, base + n.name, m.user);
      if (!d.ok) return { ok: false, why: d.errno === 'EINVAL' ? 'You cannot move a folder into itself.' : why[d.errno] };
      fs = d.fs;
    } else {
      let name = n.name;
      if (child(fs, dir.id, name)) {
        const dot = n.kind === 'file' ? name.lastIndexOf('.') : -1;
        const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
        name = `${stem} (copy)${ext}`;
        for (let i = 2; child(fs, dir.id, name); i++) name = `${stem} (copy ${i})${ext}`;
      }
      const d = copy(fs, id, base + name, m.user, m.now);
      if (!d.ok) return { ok: false, why: d.errno === 'EINVAL' ? 'You cannot copy a folder into itself.' : why[d.errno] };
      fs = d.fs;
    }
  }
  return { ok: true, m: { ...m, fs } };
}

// A USB drive formatted for Windows and phones has no Trash of its own
// here, as on many computers: deleting there is for good, and Files asks.
export const onUsb = (path: string) => path.startsWith('/media/');

export function trash(m: Machine, ids: readonly number[]): Act {
  let fs = m.fs;
  for (const id of ids) {
    const n = fs.items[id];
    if (!n) continue;
    const d = onUsb(pathOf(fs, id)) ? remove(fs, id, m.user) : toTrash(fs, id, home(m), m.user);
    if (!d.ok) return { ok: false, why: why[d.errno] };
    fs = d.fs;
  }
  return { ok: true, m: { ...m, fs } };
}

export function restoreItem(m: Machine, id: number): Act {
  const d = restoreFs(m.fs, id, m.user);
  if (d.ok) return { ok: true, m: { ...m, fs: d.fs } };
  const from = m.fs.trashed[id];
  if (d.errno === 'EEXIST') return { ok: false, why: `There is already a file called “${from ? baseName(from) : ''}” in ${from ? parentPath(from) : 'its folder'}.` };
  return { ok: false, why: `The folder it came from, ${from ? parentPath(from) : ''}, is no longer there.` };
}

export const emptyTrash = (m: Machine): Machine => ({ ...m, fs: emptyFs(m.fs, home(m), m.user) });
export const trashList = (m: Machine): Node[] => inTrash(m.fs, home(m));

// Files' Permissions tab says in words what ls -l says in letters.
export type Access = 'rw' | 'r' | 'none';
export const accessName: Record<Access, string> = { rw: 'Read and Write', r: 'Read-only', none: 'None' };
const shift = { owner: 6, group: 3, others: 0 } as const;
export function accessOf(n: Node, who: keyof typeof shift): Access {
  const b = (n.mode >> shift[who]) & 6;
  return b === 6 ? 'rw' : b & 4 ? 'r' : 'none';
}
export function setAccess(m: Machine, id: number, who: keyof typeof shift, access: Access): Act {
  const n = m.fs.items[id];
  if (!n) return { ok: false, why: why.ENOENT };
  const bits = { rw: 6, r: 4, none: 0 }[access];
  const keepX = (n.mode >> shift[who]) & 1;
  const mode = (n.mode & ~(7 << shift[who])) | ((bits | keepX) << shift[who]);
  const d = chmod(m.fs, id, mode, m.user);
  return d.ok ? { ok: true, m: { ...m, fs: d.fs } } : { ok: false, why: 'You are not the owner, so you cannot change these permissions.' };
}

// --- Settings ---------------------------------------------------------------------

export const setSettings = (m: Machine, patch: Partial<Settings>): Machine => ({ ...m, settings: { ...m.settings, ...patch } });

// Changing accounts asks an administrator's password, as GNOME's
// "Authentication Required" does.
export const authOk = (m: Machine, password: string) => m.users.some((u) => u.username === m.user && u.admin && u.password === password);

export interface NewUser { name: string; username: string; admin: boolean; password: string; again: string }
export function addAccount(m: Machine, u: NewUser): Act {
  if (u.name.trim() === '') return { ok: false, why: 'Enter a full name' };
  const up = usernameProblem(u.username, m.users);
  if (up) return { ok: false, why: up };
  const pp = passwordProblem(u.password, u.again, u.username);
  if (pp) return { ok: false, why: pp };
  const a: Account = { username: u.username, name: u.name.trim(), admin: u.admin, password: u.password };
  return { ok: true, m: addUser(m, a) };
}

export function setAdmin(m: Machine, username: string, admin: boolean): Act {
  if (username === m.user && !admin && m.users.filter((u) => u.admin).length === 1) return { ok: false, why: 'At least one administrator account is needed.' };
  return { ok: true, m: { ...m, users: m.users.map((u) => (u.username === username ? { ...u, admin } : u)) } };
}

export function removeAccount(m: Machine, username: string): Act {
  if (username === m.user) return { ok: false, why: 'You cannot delete your own account.' };
  return { ok: true, m: { ...m, users: m.users.filter((u) => u.username !== username) } };
}

// --- Software -----------------------------------------------------------------------

// Software fetches what the repositories offer each time it opens, so its
// installs never meet apt's old-list 404.
export function storeInstall(m: Machine, o: Offer): Machine {
  return { ...m, pkgs: { ...install(m.pkgs, o), listsFresh: true } };
}

export function storeRemove(m: Machine, o: Offer): Machine {
  const wins = m.desk.wins.filter((w) => w.app !== `app:${o.app}`);
  return { ...m, pkgs: uninstall(m.pkgs, o.id), desk: { ...m.desk, wins, focus: wins.some((w) => w.id === m.desk.focus) ? m.desk.focus : null } };
}

export const refreshLists = (m: Machine): Machine => ({ ...m, pkgs: { ...m.pkgs, listsFresh: true } });
export const updateAll = (m: Machine): Machine => ({ ...m, pkgs: { ...upgradeAll(m.pkgs), listsFresh: true } });
export const installedHere = (m: Machine, o: Offer) => isInstalled(m.pkgs, o.id, o.source);

// --- Power and the lock screen ----------------------------------------------------

export const lock = (m: Machine): Machine => ({ ...m, locked: true });
export function unlock(m: Machine, password: string): Act {
  const me = m.users.find((u) => u.username === m.user);
  return me && me.password === password ? { ok: true, m: { ...m, locked: false } } : { ok: false, why: 'Sorry, that didn’t work. Please try again.' };
}
export const restartNow = (m: Machine): Machine => restart(m, kernelInstalled(m.pkgs));
