// Copied from web/src/complabs/files/tasks.ts; keep the two in step. The
// only difference: the "how" lines say tap where the website says click,
// since the phone's file manager is worked by touch (FileManager.tsx).
// The files lab's tasks. A task is an instruction and the conditions the
// file system must meet when it is done: work is checked from where the
// files and folders have ended up, never from which buttons were pressed,
// so any correct way of doing it passes.

import { at, build, pathOf, type FS, type Seed } from './fs';

export type Condition =
  // A folder is at this path.
  | { kind: 'folder'; path: string }
  // A file is at this path; with `doc`, it must be that very document (not another file given its name).
  | { kind: 'file'; path: string; doc?: string }
  // Nothing is at this path.
  | { kind: 'gone'; path: string }
  // Something with this name is, or is not, in the Recycle Bin.
  | { kind: 'binned'; name: string }
  | { kind: 'not-binned'; name: string }
  | { kind: 'bin-empty' }
  // This folder is the one open in the window.
  | { kind: 'open'; path: string };

// What is looked at: the file system and the folder open in the window
// (null while the Recycle Bin is shown).
export interface World { fs: FS; cwd: number | null }

const shown = (path: string) => path.replace(/\//g, '\\').replace(/^E:\\?$/i, 'the USB drive (E:)');
const leaf = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;
const within = (path: string) => {
  const parts = path.split(/[\\/]/).filter(Boolean);
  parts.pop();
  if (parts.length === 0) return 'your folder';
  return parts.length === 1 && /^E:$/i.test(parts[0] as string) ? 'the USB drive (E:)' : parts.join('\\');
};

export function met(c: Condition, w: World): boolean {
  switch (c.kind) {
    case 'folder': return at(w.fs, c.path)?.kind === 'folder';
    case 'file': {
      const f = at(w.fs, c.path);
      return f?.kind === 'file' && (c.doc === undefined || f.doc === c.doc);
    }
    case 'gone': return at(w.fs, c.path) === undefined;
    case 'binned': return w.fs.bin.some((b) => b.item.name.toLowerCase() === c.name.toLowerCase());
    case 'not-binned': return !w.fs.bin.some((b) => b.item.name.toLowerCase() === c.name.toLowerCase());
    case 'bin-empty': return w.fs.bin.length === 0;
    case 'open': {
      const f = at(w.fs, c.path);
      return f !== undefined && f.id === w.cwd;
    }
  }
}

// A condition in the learner's words, for the checklist.
export function describe(c: Condition): string {
  switch (c.kind) {
    case 'folder': return `There is a folder "${leaf(c.path)}" in ${within(c.path)}`;
    case 'file': return `"${leaf(c.path)}" is in ${within(c.path)}`;
    case 'gone': return `"${leaf(c.path)}" is no longer in ${within(c.path)}`;
    case 'binned': return `"${c.name}" is in the Recycle Bin`;
    case 'not-binned': return `"${c.name}" is not in the Recycle Bin`;
    case 'bin-empty': return 'The Recycle Bin is empty';
    case 'open': return `${shown(c.path)} is open`;
  }
}

export interface Task {
  id: string;
  title: string;
  // The instruction, as a teacher would give it.
  ask: string;
  // The file system the task starts from, and what is already in the Recycle Bin.
  start: () => FS;
  conditions: readonly Condition[];
  // How it is done, shown when the learner asks (never in the mastery check).
  how: readonly string[];
  // After the files are right: the full path of this item, to be typed.
  pathOf?: string;
}

export interface TaskResult { conditions: { says: string; met: boolean }[]; done: boolean }

export function check(task: Task, w: World): TaskResult {
  const conditions = task.conditions.map((c) => ({ says: describe(c), met: met(c, w) }));
  return { conditions, done: conditions.every((c) => c.met) };
}

// A typed path is right when it names the same place: capitals do not
// matter to Windows, nor does a backslash at the end.
export function pathRight(task: Task, fs: FS, typed: string): { right: boolean; answer: string } {
  const item = task.pathOf ? at(fs, task.pathOf) : undefined;
  const answer = item ? pathOf(fs, item.id) : '';
  const tidy = (s: string) => s.trim().replace(/\\+$/, '').toLowerCase();
  return { right: answer !== '' && tidy(typed) === tidy(answer), answer };
}

const f = (doc: string, kb: number) => ({ doc, kb });

// What is on the computer at the start of every task.
const home: Seed = {
  Desktop: { 'Timetable.xlsx': f('timetable', 18), 'New Text Document.txt': f('scrap', 1) },
  Documents: {
    'Biology.docx': f('biology', 46), 'Chemistry Notes.docx': f('chemistry', 62), 'Essay draft.docx': f('essay', 31),
    'WAEC Syllabus.pdf': f('syllabus', 880), 'Old homework': { 'Maths week 3.docx': f('maths3', 22), 'Maths week 4.docx': f('maths4', 25) },
  },
  Downloads: { 'photo_0012.jpg': f('photo', 2150), 'song.mp3': f('song', 4200), 'setup.exe': f('setup', 15300), 'Physics Past Questions.pdf': f('physics', 1240) },
  Pictures: { 'Class photo.jpg': f('class', 1890) },
};
const usb: Seed = { 'Project.pptx': f('project', 940) };

export function freshStart(): FS {
  return build(home, usb);
}

// As above with a letter thrown away by mistake.
function withBinnedLetter(): FS {
  const fs = build({ ...home, Documents: { ...(home.Documents as Seed), 'Admission letter.pdf': f('letter', 210) } }, usb);
  const letter = at(fs, 'Documents/Admission letter.pdf');
  if (!letter) throw new Error('the admission letter was not made');
  const { [letter.id]: _gone, ...items } = fs.items;
  return { ...fs, items, bin: [{ item: letter, children: [], from: ['Documents'] }] };
}

// Learn: one small thing at a time, each with how it is done.
export const guided: readonly Task[] = [
  {
    id: 'g-open', title: 'Open a folder', ask: 'Open the Documents folder.', start: freshStart,
    conditions: [{ kind: 'open', path: 'Documents' }],
    how: ['Tap Documents in the list of places on the left. (On the right, tap a folder twice to open it, as a double-click does, or select it and press Open.)'],
  },
  {
    id: 'g-new', title: 'Make a folder', ask: 'In Documents, make a new folder called SS2 Notes.', start: freshStart,
    conditions: [{ kind: 'folder', path: 'Documents/SS2 Notes' }],
    how: ['Open Documents.', 'Press New folder. A folder appears with its name ready to be typed over.', 'Type SS2 Notes and press Enter.'],
  },
  {
    id: 'g-rename', title: 'Rename a file', ask: 'In Documents, rename Biology.docx to Cell Structure.docx. Keep the .docx at the end.', start: freshStart,
    conditions: [{ kind: 'file', path: 'Documents/Cell Structure.docx', doc: 'biology' }, { kind: 'gone', path: 'Documents/Biology.docx' }],
    how: ['Open Documents and tap Biology.docx once to select it.', 'Press Rename (on a keyboard, F2).', 'Type the new name, ending in .docx, and press Done (Enter on a keyboard). The part after the dot is the file extension: it tells the computer which program opens the file, so it is kept.'],
  },
  {
    id: 'g-move', title: 'Move a file', ask: 'Move song.mp3 from Downloads to Music.', start: freshStart,
    conditions: [{ kind: 'file', path: 'Music/song.mp3', doc: 'song' }, { kind: 'gone', path: 'Downloads/song.mp3' }],
    how: ['Open Downloads and select song.mp3.', 'Press Cut (Ctrl+X). The file fades: it is waiting to be moved.', 'Open Music and press Paste (Ctrl+V). The file is now in Music and no longer in Downloads.'],
  },
  {
    id: 'g-copy', title: 'Copy a file to a USB drive', ask: 'Copy Timetable.xlsx from the Desktop to the USB drive (E:). It must still be on the Desktop afterwards.', start: freshStart,
    conditions: [{ kind: 'file', path: 'E:/Timetable.xlsx', doc: 'timetable' }, { kind: 'file', path: 'Desktop/Timetable.xlsx', doc: 'timetable' }],
    how: ['Open Desktop and select Timetable.xlsx.', 'Press Copy (Ctrl+C). Nothing seems to happen: the file is remembered on the clipboard.', 'Open USB Drive (E:) and press Paste (Ctrl+V). There are now two: the original and the copy.'],
  },
  {
    id: 'g-delete', title: 'Delete a file', ask: 'Delete Essay draft.docx from Documents.', start: freshStart,
    conditions: [{ kind: 'gone', path: 'Documents/Essay draft.docx' }, { kind: 'binned', name: 'Essay draft.docx' }],
    how: ['Open Documents and select Essay draft.docx.', 'Press Delete (the Delete key does the same). The file goes to the Recycle Bin: it is not destroyed yet, and can still be got back.'],
  },
  {
    id: 'g-restore', title: 'Restore a deleted file', ask: 'Admission letter.pdf was deleted from Documents by mistake. Get it back from the Recycle Bin.', start: withBinnedLetter,
    conditions: [{ kind: 'file', path: 'Documents/Admission letter.pdf', doc: 'letter' }, { kind: 'not-binned', name: 'Admission letter.pdf' }],
    how: ['Tap Recycle Bin on the left. The deleted file is listed there.', 'Select it and press Restore. It goes back to the folder it was deleted from: open Documents to see it.'],
  },
];

// Practise: whole jobs, with the checklist ticking as the work is done.
export const practice: readonly Task[] = [
  {
    id: 'p-organise', title: 'Organise your notes', start: freshStart,
    ask: 'In Documents, make a folder called SS2 Notes. Move Biology.docx and Chemistry Notes.docx into it.',
    conditions: [
      { kind: 'folder', path: 'Documents/SS2 Notes' },
      { kind: 'file', path: 'Documents/SS2 Notes/Biology.docx', doc: 'biology' },
      { kind: 'file', path: 'Documents/SS2 Notes/Chemistry Notes.docx', doc: 'chemistry' },
      { kind: 'gone', path: 'Documents/Biology.docx' }, { kind: 'gone', path: 'Documents/Chemistry Notes.docx' },
    ],
    how: ['Open Documents and press New folder; name it SS2 Notes.', 'Select Biology.docx, press Cut, open SS2 Notes, press Paste.', 'Go back to Documents (Up) and do the same for Chemistry Notes.docx. Pressing and holding a file adds it to what is selected (Ctrl-click on a computer), so both can be cut at once.'],
    pathOf: 'Documents/SS2 Notes/Biology.docx',
  },
  {
    id: 'p-rename', title: 'Name a photo properly', start: freshStart,
    ask: 'The camera called a photo photo_0012.jpg. It is in Downloads. Rename it Science Fair.jpg and move it to Pictures.',
    conditions: [{ kind: 'file', path: 'Pictures/Science Fair.jpg', doc: 'photo' }, { kind: 'gone', path: 'Downloads/photo_0012.jpg' }, { kind: 'gone', path: 'Downloads/Science Fair.jpg' }],
    how: ['Open Downloads, select photo_0012.jpg and press Rename. Type Science Fair.jpg and press Enter.', 'With it still selected press Cut, open Pictures and press Paste.'],
    pathOf: 'Pictures/Science Fair.jpg',
  },
  {
    id: 'p-backup', title: 'Back up to a USB drive', start: freshStart,
    ask: 'Make a folder called Backup on the USB drive (E:). Copy WAEC Syllabus.pdf from Documents into it. The original must stay in Documents.',
    conditions: [{ kind: 'folder', path: 'E:/Backup' }, { kind: 'file', path: 'E:/Backup/WAEC Syllabus.pdf', doc: 'syllabus' }, { kind: 'file', path: 'Documents/WAEC Syllabus.pdf', doc: 'syllabus' }],
    how: ['Open USB Drive (E:), press New folder and name it Backup.', 'Open Documents, select WAEC Syllabus.pdf and press Copy (not Cut: a backup is a second copy).', 'Open USB Drive (E:), open Backup and press Paste.'],
    pathOf: 'E:/Backup/WAEC Syllabus.pdf',
  },
  {
    id: 'p-clean', title: 'Clean up, carefully', start: withBinnedLetter,
    ask: 'Admission letter.pdf was deleted from Documents by mistake: get it back. Then delete setup.exe from Downloads and New Text Document.txt from the Desktop, and empty the Recycle Bin.',
    conditions: [
      { kind: 'file', path: 'Documents/Admission letter.pdf', doc: 'letter' },
      { kind: 'gone', path: 'Downloads/setup.exe' }, { kind: 'gone', path: 'Desktop/New Text Document.txt' }, { kind: 'bin-empty' },
    ],
    how: ['Open the Recycle Bin first, select Admission letter.pdf and press Restore. Emptying the bin before this would destroy it for good.', 'Delete setup.exe from Downloads and New Text Document.txt from the Desktop.', 'Open the Recycle Bin and press Empty Recycle Bin.'],
  },
];

// The mastery check: jobs not met in practice, with different names.
export const mastery: readonly Task[] = [
  {
    id: 'm-nested', title: 'Task 1', start: freshStart,
    ask: 'In Documents, make a folder called Term 2, and inside it a folder called Physics. Move Physics Past Questions.pdf from Downloads into the Physics folder.',
    conditions: [
      { kind: 'folder', path: 'Documents/Term 2' }, { kind: 'folder', path: 'Documents/Term 2/Physics' },
      { kind: 'file', path: 'Documents/Term 2/Physics/Physics Past Questions.pdf', doc: 'physics' }, { kind: 'gone', path: 'Downloads/Physics Past Questions.pdf' },
    ],
    how: [], pathOf: 'Documents/Term 2/Physics/Physics Past Questions.pdf',
  },
  {
    id: 'm-copy', title: 'Task 2', start: freshStart,
    ask: 'Copy Essay draft.docx from Documents to the USB drive (E:). On the USB drive, rename the copy English Essay.docx. The file in Documents keeps its name.',
    conditions: [
      { kind: 'file', path: 'E:/English Essay.docx', doc: 'essay' }, { kind: 'file', path: 'Documents/Essay draft.docx', doc: 'essay' }, { kind: 'gone', path: 'E:/Essay draft.docx' },
    ],
    how: [], pathOf: 'E:/English Essay.docx',
  },
  {
    id: 'm-clean', title: 'Task 3', start: withBinnedLetter,
    ask: 'Restore Admission letter.pdf from the Recycle Bin. Delete the folder Old homework from Documents and the file song.mp3 from Downloads. Leave the Recycle Bin empty. Then move Admission letter.pdf to the Desktop.',
    conditions: [
      { kind: 'file', path: 'Desktop/Admission letter.pdf', doc: 'letter' }, { kind: 'gone', path: 'Documents/Admission letter.pdf' },
      { kind: 'gone', path: 'Documents/Old homework' }, { kind: 'gone', path: 'Downloads/song.mp3' }, { kind: 'bin-empty' },
    ],
    how: [],
  },
];
