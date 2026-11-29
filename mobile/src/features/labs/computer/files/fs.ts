// Copied from web/src/complabs/files/fs.ts; keep the two in step.
// A small file system for the files lab, apart from React: folders and
// files on a hard disk (C:) and a USB drive (E:), with a Recycle Bin. It
// follows what Windows does, since that is what a school's computer room
// and the examination's questions use: names are not case sensitive, some
// characters cannot be in a name, a deleted file goes to the Recycle Bin
// (but from a USB drive it is gone at once), and a copy that would clash
// with a name already there is called "... - Copy".
//
// Every operation takes a file system and returns a new one or the reason
// it cannot be done, in the words the learner is shown.

export type Kind = 'folder' | 'file';

export interface Item {
  id: number;
  name: string;
  kind: Kind;
  // The folder it is in; null for the roots (the two drives' top folders).
  parent: number | null;
  // A place of the system's own (Documents, Desktop): it cannot be renamed, moved or deleted.
  fixed?: boolean;
  // What a file is, kept through renaming, moving and copying, so a task
  // can ask for "the biology notes" wherever they now are and whatever they are called.
  doc?: string;
  // Size in kilobytes, for a file.
  kb?: number;
}

// Something in the Recycle Bin: the item, everything inside it, and the
// names of the folders it was deleted from (from the learner's folder down).
export interface Binned { item: Item; children: Item[]; from: string[] }

export interface FS {
  items: Readonly<Record<number, Item>>;
  bin: readonly Binned[];
  next: number;
}

export type Done = { ok: true; fs: FS; id?: number } | { ok: false; why: string };

// The roots. C:\Users\Ada is the learner's own folder ("home"); the
// places in it are fixed.
export const HOME = 1;
export const USB = 2;
export const HOME_PATH = 'C:\\Users\\Ada';
export const USB_PATH = 'E:';
export const places = ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures'] as const;

export interface Seed { [name: string]: Seed | { doc: string; kb: number } }

const isFile = (v: Seed | { doc: string; kb: number }): v is { doc: string; kb: number } => typeof (v as { doc?: unknown }).doc === 'string';

// A file system from a description: what is in the home folder (its
// places are made whether named or not) and on the USB drive.
export function build(home: Seed, usb: Seed = {}): FS {
  const items: Record<number, Item> = {
    [HOME]: { id: HOME, name: 'Ada', kind: 'folder', parent: null, fixed: true },
    [USB]: { id: USB, name: 'USB Drive (E:)', kind: 'folder', parent: null, fixed: true },
  };
  let next = 3;
  const add = (parent: number, seed: Seed, fixed: boolean) => {
    for (const [name, v] of Object.entries(seed)) {
      const id = next++;
      if (isFile(v)) items[id] = { id, name, kind: 'file', parent, doc: v.doc, kb: v.kb };
      else {
        items[id] = { id, name, kind: 'folder', parent, ...(fixed ? { fixed: true } : {}) };
        add(id, v, false);
      }
    }
  };
  const withPlaces: Seed = {};
  for (const p of places) withPlaces[p] = (home[p] as Seed | undefined) ?? {};
  add(HOME, withPlaces, true);
  add(USB, usb, false);
  return { items, bin: [], next };
}

export function childrenOf(fs: FS, folder: number): Item[] {
  return Object.values(fs.items).filter((i) => i.parent === folder).sort(byName);
}

// Folders first, then by name, as a file manager lists them.
function byName(a: Item, b: Item): number {
  if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
  return a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function childNamed(fs: FS, folder: number, name: string): Item | undefined {
  return Object.values(fs.items).find((i) => i.parent === folder && same(i.name, name));
}

export function rootOf(fs: FS, id: number): number {
  let at = fs.items[id];
  while (at && at.parent !== null) at = fs.items[at.parent];
  return at?.id ?? HOME;
}

export const onUsb = (fs: FS, id: number) => rootOf(fs, id) === USB;

// The names from a root down to an item, the root left out.
export function namesTo(fs: FS, id: number): string[] {
  const names: string[] = [];
  let at = fs.items[id];
  while (at && at.parent !== null) {
    names.unshift(at.name);
    at = fs.items[at.parent];
  }
  return names;
}

// The full path as Windows writes it: C:\Users\Ada\Documents\Biology.docx, E:\Project.pptx.
export function pathOf(fs: FS, id: number): string {
  const names = namesTo(fs, id);
  const root = onUsb(fs, id) ? USB_PATH : HOME_PATH;
  return names.length === 0 ? (root === USB_PATH ? 'E:\\' : root) : `${root}\\${names.join('\\')}`;
}

// The item at a path written from the learner's folder ("Documents/SS2
// Notes") or from the USB drive ("E:/Backup"); either slash will do.
export function at(fs: FS, path: string): Item | undefined {
  const parts = path.split(/[\\/]/).filter(Boolean);
  let here = HOME;
  if (parts[0] && same(parts[0], 'E:')) {
    here = USB;
    parts.shift();
  }
  for (const name of parts) {
    const child = childNamed(fs, here, name);
    if (!child) return undefined;
    here = child.id;
  }
  return fs.items[here];
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

// Why a name cannot be used, or null when it can.
export function nameFault(name: string): string | null {
  const t = name.trim();
  if (t === '') return 'A name cannot be empty.';
  if (/[\\/:*?"<>|]/.test(t)) return 'A name cannot contain any of these characters: \\ / : * ? " < > |';
  if (t.endsWith('.')) return 'A name cannot end with a full stop.';
  if (t.length > 255) return 'That name is too long.';
  return null;
}

const put = (fs: FS, item: Item): FS => ({ ...fs, items: { ...fs.items, [item.id]: item } });

// A name not yet used in a folder: "New folder", then "New folder (2)".
export function freeName(fs: FS, folder: number, wanted: string): string {
  if (!childNamed(fs, folder, wanted)) return wanted;
  for (let n = 2; ; n++) {
    const name = `${wanted} (${n})`;
    if (!childNamed(fs, folder, name)) return name;
  }
}

export function createFolder(fs: FS, parent: number, name: string): Done {
  const fault = nameFault(name);
  if (fault) return { ok: false, why: fault };
  const into = fs.items[parent];
  if (!into || into.kind !== 'folder') return { ok: false, why: 'A folder can only be made inside a folder.' };
  const t = name.trim();
  if (childNamed(fs, parent, t)) return { ok: false, why: `There is already a file or folder named "${t}" here.` };
  const id = fs.next;
  return { ok: true, id, fs: { ...put(fs, { id, name: t, kind: 'folder', parent }), next: id + 1 } };
}

export function rename(fs: FS, id: number, name: string): Done {
  const item = fs.items[id];
  if (!item) return { ok: false, why: 'That item is no longer there.' };
  if (item.fixed) return { ok: false, why: `"${item.name}" is one of the computer's own folders and cannot be renamed here.` };
  const fault = nameFault(name);
  if (fault) return { ok: false, why: fault };
  const t = name.trim();
  const clash = childNamed(fs, item.parent as number, t);
  if (clash && clash.id !== id) return { ok: false, why: `There is already a file or folder named "${t}" here.` };
  return { ok: true, fs: put(fs, { ...item, name: t }) };
}

function isInside(fs: FS, id: number, folder: number): boolean {
  for (let at: Item | undefined = fs.items[folder]; at; at = at.parent === null ? undefined : fs.items[at.parent]) {
    if (at.id === id) return true;
  }
  return false;
}

function descendants(fs: FS, id: number): Item[] {
  const out: Item[] = [];
  const walk = (folder: number) => {
    for (const c of Object.values(fs.items)) {
      if (c.parent === folder) {
        out.push(c);
        walk(c.id);
      }
    }
  };
  walk(id);
  return out;
}

// Cut and paste. Moving to the folder it is already in changes nothing.
export function move(fs: FS, id: number, dest: number): Done {
  const item = fs.items[id];
  const into = fs.items[dest];
  if (!item || !into || into.kind !== 'folder') return { ok: false, why: 'That cannot be moved there.' };
  if (item.fixed) return { ok: false, why: `"${item.name}" is one of the computer's own folders and cannot be moved here.` };
  if (item.parent === dest) return { ok: true, fs };
  if (item.kind === 'folder' && isInside(fs, id, dest)) return { ok: false, why: 'A folder cannot be moved into itself or into a folder inside it.' };
  if (childNamed(fs, dest, item.name)) return { ok: false, why: `"${into.name}" already has a file or folder named "${item.name}". Rename one of them first.` };
  return { ok: true, fs: put(fs, { ...item, parent: dest }) };
}

// "Biology.docx" → "Biology - Copy.docx", then "Biology - Copy (2).docx".
export function copyName(fs: FS, folder: number, name: string, kind: Kind): string {
  if (!childNamed(fs, folder, name)) return name;
  const dot = kind === 'file' ? name.lastIndexOf('.') : -1;
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 1; ; n++) {
    const made = `${stem} - Copy${n === 1 ? '' : ` (${n})`}${ext}`;
    if (!childNamed(fs, folder, made)) return made;
  }
}

// Copy and paste: the original stays where it is. A folder is copied with
// everything in it.
export function copy(fs: FS, id: number, dest: number): Done {
  const item = fs.items[id];
  const into = fs.items[dest];
  if (!item || !into || into.kind !== 'folder') return { ok: false, why: 'That cannot be copied there.' };
  if (item.fixed) return { ok: false, why: `"${item.name}" is one of the computer's own folders and cannot be copied here.` };
  if (item.kind === 'folder' && isInside(fs, id, dest)) return { ok: false, why: 'A folder cannot be copied into itself or into a folder inside it.' };
  let next = fs.next;
  const items = { ...fs.items };
  const top = next;
  const clone = (source: Item, parent: number, name: string) => {
    const made = next++;
    items[made] = { ...source, id: made, parent, name };
    if (source.kind === 'folder') for (const c of childrenOf(fs, source.id)) clone(c, made, c.name);
  };
  clone(item, dest, copyName(fs, dest, item.name, item.kind));
  return { ok: true, id: top, fs: { ...fs, items, next } };
}

// Delete. From the hard disk an item goes to the Recycle Bin, from where
// it can be restored; from the USB drive it is deleted for good.
export function remove(fs: FS, id: number): Done {
  const item = fs.items[id];
  if (!item) return { ok: false, why: 'That item is no longer there.' };
  if (item.fixed) return { ok: false, why: `"${item.name}" is one of the computer's own folders and cannot be deleted here.` };
  const inside = descendants(fs, id);
  const gone = new Set([id, ...inside.map((c) => c.id)]);
  const items = Object.fromEntries(Object.entries(fs.items).filter(([k]) => !gone.has(Number(k))));
  if (onUsb(fs, id)) return { ok: true, fs: { ...fs, items } };
  const from = namesTo(fs, item.parent as number);
  return { ok: true, fs: { ...fs, items, bin: [...fs.bin, { item, children: inside, from }] } };
}

// Restore puts an item back where it was deleted from, making that folder
// again if it has gone since. If its name has been taken there meanwhile,
// it comes back as "name (2)".
export function restore(fs: FS, id: number): Done {
  const entry = fs.bin.find((b) => b.item.id === id);
  if (!entry) return { ok: false, why: 'That item is not in the Recycle Bin.' };
  let work: FS = { ...fs, bin: fs.bin.filter((b) => b !== entry) };
  let folder = HOME;
  for (const name of entry.from) {
    const child = childNamed(work, folder, name);
    if (child && child.kind === 'folder') folder = child.id;
    else {
      const made = createFolder(work, folder, freeName(work, folder, name));
      if (!made.ok) return made;
      work = made.fs;
      folder = made.id as number;
    }
  }
  const items = { ...work.items, [id]: { ...entry.item, parent: folder, name: freeName(work, folder, entry.item.name) } };
  for (const c of entry.children) items[c.id] = c;
  return { ok: true, fs: { ...work, items } };
}

export function emptyBin(fs: FS): FS {
  return { ...fs, bin: [] };
}

// The words for a kind of file, as the Type column of a file manager has them.
const types: Record<string, string> = {
  docx: 'Word document', xlsx: 'Excel workbook', pptx: 'PowerPoint presentation', pdf: 'PDF document', txt: 'Text document',
  jpg: 'JPEG image', png: 'PNG image', mp3: 'MP3 audio', mp4: 'MP4 video', exe: 'Application', zip: 'Compressed (zipped) folder',
};

export function typeOf(item: Item): string {
  if (item.kind === 'folder') return 'File folder';
  const ext = extensionOf(item.name);
  return types[ext] ?? (ext ? `${ext.toUpperCase()} file` : 'File');
}

export function sizeOf(kb: number | undefined): string {
  if (kb === undefined) return '';
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}
