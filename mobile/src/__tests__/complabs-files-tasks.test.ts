// Ported from web/src/complabs/files/tasks.test.ts (the same cases against the app's copy of the logic).
import { at, copy, createFolder, emptyBin, HOME, move, remove, rename, restore, USB, type Done, type FS } from '@/features/labs/computer/files/fs';
import { check, describe as say, freshStart, guided, mastery, pathRight, practice, type Task } from '@/features/labs/computer/files/tasks';

const ok = (d: Done): FS => {
  if (!d.ok) throw new Error(d.why);
  return d.fs;
};
const id = (fs: FS, path: string): number => {
  const item = at(fs, path);
  if (!item) throw new Error(`nothing at ${path}`);
  return item.id;
};
const mkdir = (fs: FS, inPath: string, name: string) => ok(createFolder(fs, inPath === '' ? HOME : id(fs, inPath), name));
const mv = (fs: FS, from: string, to: string) => ok(move(fs, id(fs, from), id(fs, to)));
const cp = (fs: FS, from: string, to: string) => ok(copy(fs, id(fs, from), to === 'E:' ? USB : id(fs, to)));
const rn = (fs: FS, path: string, name: string) => ok(rename(fs, id(fs, path), name));
const rm = (fs: FS, path: string) => ok(remove(fs, id(fs, path)));
const undelete = (fs: FS, name: string) => ok(restore(fs, (fs.bin.find((b) => b.item.name === name) as { item: { id: number } }).item.id));
const task = (list: readonly Task[], taskId: string) => list.find((t) => t.id === taskId) as Task;
const doneWith = (t: Task, fs: FS, cwd: number | null = null) => check(t, { fs, cwd }).done;

// One correct way of doing each task. Every task has one here.
const solutions: Record<string, (fs: FS) => { fs: FS; cwd?: number }> = {
  'g-open': (fs) => ({ fs, cwd: id(fs, 'Documents') }),
  'g-new': (fs) => ({ fs: mkdir(fs, 'Documents', 'SS2 Notes') }),
  'g-rename': (fs) => ({ fs: rn(fs, 'Documents/Biology.docx', 'Cell Structure.docx') }),
  'g-move': (fs) => ({ fs: mv(fs, 'Downloads/song.mp3', 'Music') }),
  'g-copy': (fs) => ({ fs: cp(fs, 'Desktop/Timetable.xlsx', 'E:') }),
  'g-delete': (fs) => ({ fs: rm(fs, 'Documents/Essay draft.docx') }),
  'g-restore': (fs) => ({ fs: undelete(fs, 'Admission letter.pdf') }),
  'p-organise': (fs) => {
    let w = mkdir(fs, 'Documents', 'SS2 Notes');
    w = mv(w, 'Documents/Biology.docx', 'Documents/SS2 Notes');
    return { fs: mv(w, 'Documents/Chemistry Notes.docx', 'Documents/SS2 Notes') };
  },
  'p-rename': (fs) => ({ fs: mv(rn(fs, 'Downloads/photo_0012.jpg', 'Science Fair.jpg'), 'Downloads/Science Fair.jpg', 'Pictures') }),
  'p-backup': (fs) => ({ fs: cp(mkdir(fs, 'E:', 'Backup'), 'Documents/WAEC Syllabus.pdf', 'E:/Backup') }),
  'p-clean': (fs) => {
    let w = undelete(fs, 'Admission letter.pdf');
    w = rm(rm(w, 'Downloads/setup.exe'), 'Desktop/New Text Document.txt');
    return { fs: emptyBin(w) };
  },
  'm-nested': (fs) => {
    const w = mkdir(mkdir(fs, 'Documents', 'Term 2'), 'Documents/Term 2', 'Physics');
    return { fs: mv(w, 'Downloads/Physics Past Questions.pdf', 'Documents/Term 2/Physics') };
  },
  'm-copy': (fs) => ({ fs: rn(cp(fs, 'Documents/Essay draft.docx', 'E:'), 'E:/Essay draft.docx', 'English Essay.docx') }),
  'm-clean': (fs) => {
    let w = undelete(fs, 'Admission letter.pdf');
    w = rm(rm(w, 'Documents/Old homework'), 'Downloads/song.mp3');
    return { fs: mv(emptyBin(w), 'Documents/Admission letter.pdf', 'Desktop') };
  },
};

describe('the files lab tasks', () => {
  const all = [...guided, ...practice, ...mastery];

  it('every task is not done at the start and is done by its solution', () => {
    expect(all.map((t) => t.id).sort()).toEqual(Object.keys(solutions).sort());
    for (const t of all) {
      const fs = t.start();
      expect(doneWith(t, fs, HOME)).toBe(false);
      const solved = (solutions[t.id] as (fs: FS) => { fs: FS; cwd?: number })(fs);
      const result = check(t, { fs: solved.fs, cwd: solved.cwd ?? null });
      expect(result.conditions.filter((c) => !c.met).map((c) => c.says)).toEqual([]);
      expect(result.done).toBe(true);
    }
  });

  it('guided and practice tasks say how; the mastery check never does', () => {
    for (const t of [...guided, ...practice]) expect(t.how.length).toBeGreaterThan(0);
    for (const t of mastery) expect(t.how).toEqual([]);
  });

  it('is checked from where things end up, whichever way it was done', () => {
    const t = task(practice, 'p-rename');
    // Moved first, renamed afterwards: as good as the other order.
    const fs = rn(mv(t.start(), 'Downloads/photo_0012.jpg', 'Pictures'), 'Pictures/photo_0012.jpg', 'Science Fair.jpg');
    expect(doneWith(t, fs)).toBe(true);
  });

  it('a copy does not pass for a move, nor a move for a copy', () => {
    const organise = task(practice, 'p-organise');
    let fs = mkdir(organise.start(), 'Documents', 'SS2 Notes');
    fs = cp(cp(fs, 'Documents/Biology.docx', 'Documents/SS2 Notes'), 'Documents/Chemistry Notes.docx', 'Documents/SS2 Notes');
    expect(check(organise, { fs, cwd: null }).conditions.filter((c) => !c.met).map((c) => c.says)).toEqual([
      '"Biology.docx" is no longer in Documents', '"Chemistry Notes.docx" is no longer in Documents',
    ]);
    const backup = task(practice, 'p-backup');
    const moved = mv(mkdir(backup.start(), 'E:', 'Backup'), 'Documents/WAEC Syllabus.pdf', 'E:/Backup');
    expect(check(backup, { fs: moved, cwd: null }).conditions.filter((c) => !c.met).map((c) => c.says)).toEqual(['"WAEC Syllabus.pdf" is in Documents']);
  });

  it('another file given the right name does not pass for the file asked for', () => {
    const t = task(guided, 'g-rename');
    let fs = rm(t.start(), 'Documents/Biology.docx');
    fs = rn(fs, 'Documents/Essay draft.docx', 'Cell Structure.docx');
    expect(doneWith(t, fs)).toBe(false);
  });

  it('emptying the bin before restoring the letter loses it', () => {
    const t = task(practice, 'p-clean');
    const fs = emptyBin(t.start());
    expect(fs.bin).toEqual([]);
    expect(check(t, { fs, cwd: null }).conditions[0]).toEqual({ says: '"Admission letter.pdf" is in Documents', met: false });
  });

  it('says each condition in plain words', () => {
    expect(say({ kind: 'folder', path: 'E:/Backup' })).toBe('There is a folder "Backup" in the USB drive (E:)');
    expect(say({ kind: 'file', path: 'Documents/Term 2/Physics/P.pdf' })).toBe('"P.pdf" is in Documents\\Term 2\\Physics');
    expect(say({ kind: 'bin-empty' })).toBe('The Recycle Bin is empty');
    expect(say({ kind: 'open', path: 'Documents' })).toBe('Documents is open');
    expect(say({ kind: 'not-binned', name: 'a.txt' })).toBe('"a.txt" is not in the Recycle Bin');
  });

  it('checks a typed path against where the file now is', () => {
    const t = task(mastery, 'm-nested');
    const fs = (solutions['m-nested'] as (fs: FS) => { fs: FS })(freshStart()).fs;
    const answer = 'C:\\Users\\Ada\\Documents\\Term 2\\Physics\\Physics Past Questions.pdf';
    expect(pathRight(t, fs, answer)).toEqual({ right: true, answer });
    expect(pathRight(t, fs, ` ${answer.toLowerCase()} `).right).toBe(true);
    expect(pathRight(t, fs, 'C:/Users/Ada/Documents/Term 2/Physics/Physics Past Questions.pdf').right).toBe(false);
    expect(pathRight(t, fs, 'Documents\\Term 2\\Physics\\Physics Past Questions.pdf').right).toBe(false);
    expect(pathRight(task(mastery, 'm-copy'), (solutions['m-copy'] as (fs: FS) => { fs: FS })(freshStart()).fs, 'E:\\English Essay.docx').right).toBe(true);
    // Before the work is done there is nothing to name.
    expect(pathRight(t, freshStart(), answer)).toEqual({ right: false, answer: '' });
  });
});
