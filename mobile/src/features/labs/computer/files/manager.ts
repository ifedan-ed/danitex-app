// The file manager's moves over several items at once, apart from React:
// paste (move or copy each item on the clipboard), delete and restore. On
// the website these loops live inside FileManager.tsx; here they are pure,
// so the tests hold them, and the screen only says what they report.
import { copy, move, remove, restore, type FS } from "./fs";

export interface Clip { ids: number[]; mode: "cut" | "copy" }

/** What a move over several items did: the file system as far as it got
 * (an earlier item may have gone through before a later one was refused),
 * how many went through, and the reason one was refused. */
export interface Many { fs: FS; count: number; why?: string }

function each(fs: FS, ids: readonly number[], step: (work: FS, id: number) => ReturnType<typeof move>): Many {
  let work = fs;
  let count = 0;
  for (const id of ids) {
    const done = step(work, id);
    if (!done.ok) return { fs: work, count, why: done.why };
    work = done.fs;
    count++;
  }
  return { fs: work, count };
}

export const pasteAll = (fs: FS, clip: Clip, into: number): Many =>
  each(fs, clip.ids, (work, id) => (clip.mode === "cut" ? move(work, id, into) : copy(work, id, into)));

export const removeAll = (fs: FS, ids: readonly number[]): Many => each(fs, ids, remove);

export const restoreAll = (fs: FS, ids: readonly number[]): Many => each(fs, ids, restore);

/** "Biology.docx" or "3 items", for what the manager says. */
export const what = (names: readonly string[]) => (names.length === 1 ? names[0] as string : `${names.length} items`);
