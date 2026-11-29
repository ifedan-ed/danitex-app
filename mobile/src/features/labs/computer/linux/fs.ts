// Copied from web/src/complabs/linux/fs.ts; keep the two in step.
// The Linux lab's file system: one tree from / as on any Linux computer,
// kept in memory. Items are held flat by id, each knowing its parent, so a
// move keeps an item's id (the same file, somewhere else) and a copy makes
// new ones: tasks tell a moved file from a copy by that, as the Files and
// folders lab does. Every item has an owner and the nine permission bits;
// a group is not modelled, so the middle three bits are shown and kept but
// only the owner's and others' are ever asked about (docs/computer-labs.md).
// Every operation returns a new file system or the error Linux would give,
// by its errno name; the shell and the file manager put it into words.
// No React here.

export type Kind = 'dir' | 'file';

export interface Node {
  id: number;
  parent: number | null;
  name: string;
  kind: Kind;
  owner: string;
  // The permission bits, as chmod takes them: 0o755, 0o644.
  mode: number;
  // A text file's words. A file made for the lab with no words to read
  // (a photo, a song) has a `size` instead, and `cat` shows it is not text.
  text?: string;
  size?: number;
  // Minutes from the lab's clock (machine.ts), for `ls -l`.
  mtime: number;
}

export interface FS {
  items: Readonly<Record<number, Node>>;
  next: number;
  // What is in the Trash, by id, and the path each came from (what a
  // .trashinfo file keeps on a real computer), for Restore.
  trashed: Readonly<Record<number, string>>;
}

export type Errno = 'ENOENT' | 'EEXIST' | 'ENOTDIR' | 'EISDIR' | 'EACCES' | 'ENOTEMPTY' | 'EINVAL';
export type Done = { ok: true; fs: FS; id: number } | { ok: false; errno: Errno };

export const ROOT = 0;
export const TRASH = '.local/share/Trash/files';

// The parts of a path, with . and .. worked out and ~ made the home
// folder. Two slashes are one; .. at / stays at /, as on Linux.
export function resolve(cwd: string, home: string, path: string): string {
  let p = path;
  if (p === '~' || p.startsWith('~/')) p = home + p.slice(1);
  const parts = (p.startsWith('/') ? p : `${cwd}/${p}`).split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return `/${out.join('/')}`;
}

export function childrenOf(fs: FS, id: number): Node[] {
  return Object.values(fs.items).filter((n) => n.parent === id);
}

export function child(fs: FS, id: number, name: string): Node | undefined {
  return Object.values(fs.items).find((n) => n.parent === id && n.name === name);
}

// The item at an absolute path, if there is one. Names are case-sensitive:
// notes.txt and Notes.txt are two files on Linux.
export function lookup(fs: FS, abs: string): Node | undefined {
  let at: Node | undefined = fs.items[ROOT];
  for (const part of abs.split('/').filter(Boolean)) {
    if (!at || at.kind !== 'dir') return undefined;
    at = child(fs, at.id, part);
  }
  return at;
}

// Why a path cannot be reached: a part missing, or a part that is a file.
export function missing(fs: FS, abs: string): Errno {
  let at = fs.items[ROOT] as Node;
  for (const part of abs.split('/').filter(Boolean)) {
    if (at.kind !== 'dir') return 'ENOTDIR';
    const next = child(fs, at.id, part);
    if (!next) return 'ENOENT';
    at = next;
  }
  return at.kind === 'dir' ? 'EEXIST' : 'ENOTDIR';
}

export function pathOf(fs: FS, id: number): string {
  const names: string[] = [];
  let at = fs.items[id];
  while (at && at.parent !== null) {
    names.unshift(at.name);
    at = fs.items[at.parent];
  }
  return `/${names.join('/')}`;
}

export const parentPath = (abs: string) => abs.replace(/\/[^/]*$/, '') || '/';
export const baseName = (abs: string) => abs.split('/').filter(Boolean).pop() ?? '/';

// Whether `user` may read, write or (a folder) go into an item. root may
// do anything; anyone else is judged by the owner's bits when it is
// theirs and by the others' bits when not.
export function can(node: Node, user: string, what: 'r' | 'w' | 'x'): boolean {
  if (user === 'root') return true;
  const bits = node.owner === user ? (node.mode >> 6) & 7 : node.mode & 7;
  return (bits & { r: 4, w: 2, x: 1 }[what]) !== 0;
}

// Whether `id` is `of` or inside it: a folder cannot be moved into itself.
export function within(fs: FS, id: number, of: number): boolean {
  let at: Node | undefined = fs.items[id];
  while (at) {
    if (at.id === of) return true;
    at = at.parent === null ? undefined : fs.items[at.parent];
  }
  return false;
}

// Everything in a folder, all the way down, the folder first.
export function subtree(fs: FS, id: number): number[] {
  const out = [id];
  for (const c of childrenOf(fs, id)) out.push(...subtree(fs, c.id));
  return out;
}

export function sizeOf(n: Node): number {
  if (n.kind === 'dir') return 4096;
  if (n.text !== undefined) return new TextEncoder().encode(n.text).length;
  return n.size ?? 0;
}

// The ten characters `ls -l` begins a line with: drwxr-xr-x.
export function modeString(n: Node): string {
  const rwx = (b: number) => `${b & 4 ? 'r' : '-'}${b & 2 ? 'w' : '-'}${b & 1 ? 'x' : '-'}`;
  return `${n.kind === 'dir' ? 'd' : '-'}${rwx((n.mode >> 6) & 7)}${rwx((n.mode >> 3) & 7)}${rwx(n.mode & 7)}`;
}

function put(fs: FS, n: Node): FS {
  return { ...fs, items: { ...fs.items, [n.id]: n } };
}

// The checks every new name passes: a folder to put it in that this user
// may write to, and no item of that name there already.
function placeFor(fs: FS, abs: string, user: string): { ok: true; parent: Node } | { ok: false; errno: Errno } {
  const parent = lookup(fs, parentPath(abs));
  if (!parent) return { ok: false, errno: missing(fs, parentPath(abs)) === 'ENOTDIR' ? 'ENOTDIR' : 'ENOENT' };
  if (parent.kind !== 'dir') return { ok: false, errno: 'ENOTDIR' };
  if (abs === '/' || baseName(abs) === '') return { ok: false, errno: 'EEXIST' };
  if (child(fs, parent.id, baseName(abs))) return { ok: false, errno: 'EEXIST' };
  if (!can(parent, user, 'w') || !can(parent, user, 'x')) return { ok: false, errno: 'EACCES' };
  return { ok: true, parent };
}

export function mkdir(fs: FS, abs: string, user: string, now: number): Done {
  const place = placeFor(fs, abs, user);
  if (!place.ok) return place;
  const id = fs.next;
  return { ok: true, id, fs: { ...put(fs, { id, parent: place.parent.id, name: baseName(abs), kind: 'dir', owner: user, mode: 0o755, mtime: now }), next: id + 1 } };
}

// A new text file, or new words for one that is there (with `append`,
// after what it has). New files are rw-r--r--, as Ubuntu's umask makes them.
export function write(fs: FS, abs: string, text: string, append: boolean, user: string, now: number): Done {
  const there = lookup(fs, abs);
  if (there) {
    if (there.kind === 'dir') return { ok: false, errno: 'EISDIR' };
    if (!can(there, user, 'w')) return { ok: false, errno: 'EACCES' };
    const was = there.text ?? '';
    return { ok: true, id: there.id, fs: put(fs, { ...there, text: append ? was + text : text, size: undefined, mtime: now }) };
  }
  const place = placeFor(fs, abs, user);
  if (!place.ok) return place;
  const id = fs.next;
  return { ok: true, id, fs: { ...put(fs, { id, parent: place.parent.id, name: baseName(abs), kind: 'file', owner: user, mode: 0o644, text, mtime: now }), next: id + 1 } };
}

// Takes an item and everything in it out of the tree for good.
export function remove(fs: FS, id: number, user: string): Done {
  const n = fs.items[id];
  if (!n || n.parent === null) return { ok: false, errno: n ? 'EACCES' : 'ENOENT' };
  const parent = fs.items[n.parent] as Node;
  if (!can(parent, user, 'w')) return { ok: false, errno: 'EACCES' };
  const gone = new Set(subtree(fs, id));
  const items: Record<number, Node> = {};
  for (const [k, v] of Object.entries(fs.items)) if (!gone.has(Number(k))) items[Number(k)] = v;
  const trashed: Record<number, string> = {};
  for (const [k, v] of Object.entries(fs.trashed)) if (!gone.has(Number(k))) trashed[Number(k)] = v;
  return { ok: true, id, fs: { ...fs, items, trashed } };
}

// The same item under another folder or name. Moving onto a file of the
// same name replaces it, as mv does; onto a folder is refused.
export function move(fs: FS, id: number, to: string, user: string): Done {
  const n = fs.items[id];
  if (!n || n.parent === null) return { ok: false, errno: 'ENOENT' };
  const from = fs.items[n.parent] as Node;
  if (!can(from, user, 'w')) return { ok: false, errno: 'EACCES' };
  const parent = lookup(fs, parentPath(to));
  if (!parent || parent.kind !== 'dir') return { ok: false, errno: parent ? 'ENOTDIR' : 'ENOENT' };
  if (!can(parent, user, 'w')) return { ok: false, errno: 'EACCES' };
  if (n.kind === 'dir' && within(fs, parent.id, id)) return { ok: false, errno: 'EINVAL' };
  let work = fs;
  const there = child(fs, parent.id, baseName(to));
  if (there && there.id === id) return { ok: true, fs, id };
  if (there) {
    if (there.kind === 'dir' || n.kind === 'dir') return { ok: false, errno: there.kind === 'dir' ? 'EISDIR' : 'ENOTDIR' };
    const gone = remove(work, there.id, user);
    if (!gone.ok) return gone;
    work = gone.fs;
  }
  return { ok: true, id, fs: put(work, { ...n, parent: parent.id, name: baseName(to) }) };
}

// A new item with the same words, owned by whoever copied it (cp does not
// keep the owner); a folder is copied with everything in it.
export function copy(fs: FS, id: number, to: string, user: string, now: number): Done {
  const n = fs.items[id];
  if (!n) return { ok: false, errno: 'ENOENT' };
  if (!can(n, user, 'r')) return { ok: false, errno: 'EACCES' };
  const there = lookup(fs, to);
  let work = fs;
  if (there) {
    if (there.id === id) return { ok: false, errno: 'EINVAL' };
    if (there.kind === 'dir' || n.kind === 'dir') return { ok: false, errno: there.kind === 'dir' ? 'EISDIR' : 'ENOTDIR' };
    if (!can(there, user, 'w')) return { ok: false, errno: 'EACCES' };
    return { ok: true, id: there.id, fs: put(fs, { ...there, text: n.text, size: n.size, mtime: now }) };
  }
  const place = placeFor(fs, to, user);
  if (!place.ok) return place;
  if (n.kind === 'dir' && within(fs, place.parent.id, id)) return { ok: false, errno: 'EINVAL' };
  const top = work.next;
  const clone = (src: Node, parent: number, name: string) => {
    const nid = work.next;
    work = { ...put(work, { ...src, id: nid, parent, name, owner: user, mtime: now }), next: nid + 1 };
    for (const c of childrenOf(fs, src.id)) clone(c, nid, c.name);
  };
  clone(n, place.parent.id, baseName(to));
  return { ok: true, id: top, fs: work };
}

// Only the owner, or root, may change an item's permissions.
export function chmod(fs: FS, id: number, mode: number, user: string): Done {
  const n = fs.items[id];
  if (!n) return { ok: false, errno: 'ENOENT' };
  if (user !== 'root' && n.owner !== user) return { ok: false, errno: 'EACCES' };
  return { ok: true, id, fs: put(fs, { ...n, mode: mode & 0o777 }) };
}

// The Trash is a hidden folder in the home folder, as GNOME keeps it;
// what is put there remembers where it came from. A second item of the
// same name gets ".2" and so on, so nothing in the Trash is replaced.
export function toTrash(fs: FS, id: number, home: string, user: string): Done {
  const n = fs.items[id];
  const bin = lookup(fs, `${home}/${TRASH}`);
  if (!n || !bin) return { ok: false, errno: 'ENOENT' };
  let name = n.name;
  for (let i = 2; child(fs, bin.id, name); i++) name = `${n.name}.${i}`;
  const from = pathOf(fs, id);
  const moved = move(fs, id, `${home}/${TRASH}/${name}`, user);
  if (!moved.ok) return moved;
  return { ...moved, fs: { ...moved.fs, trashed: { ...moved.fs.trashed, [id]: from } } };
}

export function inTrash(fs: FS, home: string): Node[] {
  const bin = lookup(fs, `${home}/${TRASH}`);
  return bin ? childrenOf(fs, bin.id) : [];
}

// Back to where it was, under its own name. Refused when that folder has
// gone or something else now has the name.
export function restore(fs: FS, id: number, user: string): Done {
  const from = fs.trashed[id];
  if (!from) return { ok: false, errno: 'ENOENT' };
  if (lookup(fs, from)) return { ok: false, errno: 'EEXIST' };
  const moved = move(fs, id, from, user);
  if (!moved.ok) return moved;
  const { [id]: _was, ...trashed } = moved.fs.trashed;
  return { ...moved, fs: { ...moved.fs, trashed } };
}

export function emptyTrash(fs: FS, home: string, user: string): FS {
  let work = fs;
  for (const n of inTrash(fs, home)) {
    const gone = remove(work, n.id, user);
    if (gone.ok) work = gone.fs;
  }
  return work;
}

// A tree to start from, written as nested objects: a string is a text
// file's words, a number a file's size with no words to read, an object a
// folder. Entries starting with "@" set the folder's owner and mode
// ('@': 'root 755'); "file@" does the same for one file.
export type Seed = { [name: string]: string | number | Seed };

export function build(seed: Seed, now = 0): FS {
  const items: Record<number, Node> = {};
  let next = 0;
  const add = (parent: number | null, name: string, kind: Kind, owner: string, mode: number, extra: Partial<Node>) => {
    const id = next++;
    items[id] = { id, parent, name, kind, owner, mode, mtime: now, ...extra };
    return id;
  };
  const meta = (s: string | undefined, owner: string, mode: number): [string, number] => {
    if (!s) return [owner, mode];
    const [o, m] = s.split(' ');
    return [o ?? owner, m ? parseInt(m, 8) : mode];
  };
  const walk = (parent: number, spec: Seed, owner: string) => {
    for (const [name, v] of Object.entries(spec)) {
      if (name.includes('@')) continue;
      const [o, m] = meta(spec[`${name}@`] as string | undefined, owner, typeof v === 'object' ? 0o755 : 0o644);
      if (typeof v === 'object') {
        const [fo, fm] = meta(v['@'] as string | undefined, o, m);
        walk(add(parent, name, 'dir', fo, fm, {}), v, fo);
      } else if (typeof v === 'string') add(parent, name, 'file', o, m, { text: v });
      else add(parent, name, 'file', o, m, { size: v });
    }
  };
  const [ro, rm] = meta(seed['@'] as string | undefined, 'root', 0o755);
  walk(add(null, '', 'dir', ro, rm, {}), seed, ro);
  return { items, next, trashed: {} };
}
