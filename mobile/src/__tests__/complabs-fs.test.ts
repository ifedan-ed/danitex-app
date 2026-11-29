// Ported from web/src/complabs/files/fs.test.ts (the same cases against the app's copy of the logic).
import { at, build, childrenOf, copy, createFolder, emptyBin, extensionOf, HOME, move, nameFault, pathOf, remove, rename, restore, sizeOf, typeOf, USB, type Done, type FS } from '@/features/labs/computer/files/fs';

const start = () => build(
  { Documents: { 'Biology.docx': { doc: 'bio', kb: 46 }, 'Old homework': { 'Maths.docx': { doc: 'maths', kb: 22 } } }, Desktop: { 'Timetable.xlsx': { doc: 'tt', kb: 18 } } },
  { 'Project.pptx': { doc: 'project', kb: 940 } },
);
const ok = (d: Done): FS => {
  if (!d.ok) throw new Error(d.why);
  return d.fs;
};
const why = (d: Done): string => (d.ok ? 'done' : d.why);
const id = (fs: FS, path: string): number => {
  const item = at(fs, path);
  if (!item) throw new Error(`nothing at ${path}`);
  return item.id;
};
const names = (fs: FS, path: string) => childrenOf(fs, id(fs, path)).map((i) => i.name);

describe('the files lab file system', () => {
  it('starts with the places of a home folder and a USB drive', () => {
    const fs = start();
    expect(childrenOf(fs, HOME).map((i) => i.name)).toEqual(['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures']);
    expect(names(fs, 'Documents')).toEqual(['Old homework', 'Biology.docx']);
    expect(childrenOf(fs, USB).map((i) => i.name)).toEqual(['Project.pptx']);
  });

  it('writes paths as Windows does', () => {
    const fs = start();
    expect(pathOf(fs, id(fs, 'Documents/Biology.docx'))).toBe('C:\\Users\\Ada\\Documents\\Biology.docx');
    expect(pathOf(fs, id(fs, 'Documents/Old homework/Maths.docx'))).toBe('C:\\Users\\Ada\\Documents\\Old homework\\Maths.docx');
    expect(pathOf(fs, id(fs, 'E:/Project.pptx'))).toBe('E:\\Project.pptx');
    expect(pathOf(fs, USB)).toBe('E:\\');
    expect(pathOf(fs, HOME)).toBe('C:\\Users\\Ada');
    // Either slash, any capitals.
    expect(at(fs, 'documents\\biology.DOCX')?.name).toBe('Biology.docx');
    expect(at(fs, 'Documents/None.docx')).toBeUndefined();
  });

  it('makes a folder, refusing a bad name or one already there', () => {
    let fs = start();
    const made = createFolder(fs, id(fs, 'Documents'), '  SS2 Notes ');
    fs = ok(made);
    expect(at(fs, 'Documents/SS2 Notes')?.kind).toBe('folder');
    expect(why(createFolder(fs, id(fs, 'Documents'), 'ss2 notes'))).toBe('There is already a file or folder named "ss2 notes" here.');
    expect(why(createFolder(fs, id(fs, 'Documents'), 'Notes: SS2'))).toBe('A name cannot contain any of these characters: \\ / : * ? " < > |');
    expect(why(createFolder(fs, id(fs, 'Documents'), '   '))).toBe('A name cannot be empty.');
    expect(why(createFolder(fs, id(fs, 'Documents/Biology.docx'), 'In a file'))).toBe('A folder can only be made inside a folder.');
    expect(nameFault('What?')).not.toBeNull();
    expect(nameFault('Notes.')).toBe('A name cannot end with a full stop.');
    expect(nameFault('Notes (2).docx')).toBeNull();
  });

  it('renames, keeping what the file is', () => {
    let fs = start();
    fs = ok(rename(fs, id(fs, 'Documents/Biology.docx'), 'Cell Structure.docx'));
    expect(at(fs, 'Documents/Cell Structure.docx')?.doc).toBe('bio');
    expect(at(fs, 'Documents/Biology.docx')).toBeUndefined();
    // A change of capitals only is a rename, not a clash with itself.
    fs = ok(rename(fs, id(fs, 'Documents/Cell Structure.docx'), 'cell structure.docx'));
    expect(names(fs, 'Documents')).toEqual(['Old homework', 'cell structure.docx']);
    expect(why(rename(fs, id(fs, 'Documents/cell structure.docx'), 'old HOMEWORK'))).toBe('There is already a file or folder named "old HOMEWORK" here.');
    expect(why(rename(fs, id(fs, 'Documents'), 'Docs'))).toBe('"Documents" is one of the computer\'s own folders and cannot be renamed here.');
  });

  it('moves a file or a folder, but not a folder into itself', () => {
    let fs = start();
    fs = ok(move(fs, id(fs, 'Documents/Biology.docx'), id(fs, 'Documents/Old homework')));
    expect(names(fs, 'Documents/Old homework')).toEqual(['Biology.docx', 'Maths.docx']);
    expect(names(fs, 'Documents')).toEqual(['Old homework']);
    fs = ok(createFolder(fs, id(fs, 'Documents/Old homework'), 'Inner'));
    expect(why(move(fs, id(fs, 'Documents/Old homework'), id(fs, 'Documents/Old homework/Inner')))).toBe('A folder cannot be moved into itself or into a folder inside it.');
    expect(why(move(fs, id(fs, 'Documents/Old homework'), id(fs, 'Documents/Old homework')))).toBe('A folder cannot be moved into itself or into a folder inside it.');
    fs = ok(move(fs, id(fs, 'Documents/Old homework'), USB));
    expect(pathOf(fs, id(fs, 'E:/Old homework/Maths.docx'))).toBe('E:\\Old homework\\Maths.docx');
    expect(why(move(fs, id(fs, 'Desktop'), USB))).toBe('"Desktop" is one of the computer\'s own folders and cannot be moved here.');
  });

  it('refuses a move onto a name already there', () => {
    let fs = start();
    fs = ok(copy(fs, id(fs, 'Documents/Biology.docx'), USB));
    expect(why(move(fs, id(fs, 'Documents/Biology.docx'), USB))).toBe('"USB Drive (E:)" already has a file or folder named "Biology.docx". Rename one of them first.');
  });

  it('copies, leaving the original, and names a second copy "- Copy"', () => {
    let fs = start();
    const docs = id(fs, 'Documents');
    fs = ok(copy(fs, id(fs, 'Documents/Biology.docx'), USB));
    expect(at(fs, 'E:/Biology.docx')?.doc).toBe('bio');
    expect(at(fs, 'Documents/Biology.docx')?.doc).toBe('bio');
    fs = ok(copy(fs, id(fs, 'Documents/Biology.docx'), docs));
    fs = ok(copy(fs, id(fs, 'Documents/Biology.docx'), docs));
    expect(names(fs, 'Documents')).toEqual(['Old homework', 'Biology - Copy (2).docx', 'Biology - Copy.docx', 'Biology.docx']);
    // A folder is copied with what is in it; the copies are new items.
    fs = ok(copy(fs, id(fs, 'Documents/Old homework'), USB));
    expect(at(fs, 'E:/Old homework/Maths.docx')?.doc).toBe('maths');
    expect(id(fs, 'E:/Old homework/Maths.docx')).not.toBe(id(fs, 'Documents/Old homework/Maths.docx'));
    fs = ok(copy(fs, id(fs, 'Documents/Old homework'), docs));
    expect(names(fs, 'Documents')[0]).toBe('Old homework');
    expect(names(fs, 'Documents')[1]).toBe('Old homework - Copy');
    expect(why(copy(fs, id(fs, 'Documents/Old homework'), id(fs, 'Documents/Old homework')))).toBe('A folder cannot be copied into itself or into a folder inside it.');
  });

  it('deletes to the Recycle Bin and restores to where it was', () => {
    let fs = start();
    const bio = id(fs, 'Documents/Biology.docx');
    fs = ok(remove(fs, bio));
    expect(at(fs, 'Documents/Biology.docx')).toBeUndefined();
    expect(fs.bin.map((b) => b.item.name)).toEqual(['Biology.docx']);
    fs = ok(restore(fs, bio));
    expect(at(fs, 'Documents/Biology.docx')?.doc).toBe('bio');
    expect(fs.bin).toEqual([]);
    expect(why(restore(fs, bio))).toBe('That item is not in the Recycle Bin.');
  });

  it('deletes a folder with what is in it, and brings all of it back', () => {
    let fs = start();
    const folder = id(fs, 'Documents/Old homework');
    fs = ok(remove(fs, folder));
    expect(at(fs, 'Documents/Old homework')).toBeUndefined();
    expect(Object.values(fs.items).some((i) => i.name === 'Maths.docx')).toBe(false);
    fs = ok(restore(fs, folder));
    expect(at(fs, 'Documents/Old homework/Maths.docx')?.doc).toBe('maths');
  });

  it('restores into a folder that has been deleted since by making it again', () => {
    let fs = start();
    const maths = id(fs, 'Documents/Old homework/Maths.docx');
    fs = ok(remove(fs, maths));
    fs = ok(remove(fs, id(fs, 'Documents/Old homework')));
    fs = ok(restore(fs, maths));
    expect(pathOf(fs, maths)).toBe('C:\\Users\\Ada\\Documents\\Old homework\\Maths.docx');
    expect(fs.bin.map((b) => b.item.name)).toEqual(['Old homework']);
  });

  it('restores beside a file that has taken its name as "name (2)"', () => {
    let fs = start();
    const bio = id(fs, 'Documents/Biology.docx');
    fs = ok(remove(fs, bio));
    fs = ok(createFolder(fs, id(fs, 'Documents'), 'Biology.docx'));
    fs = ok(restore(fs, bio));
    expect(fs.items[bio]?.name).toBe('Biology.docx (2)');
  });

  it('deletes from a USB drive for good, and emptying the bin is for good too', () => {
    let fs = start();
    fs = ok(remove(fs, id(fs, 'E:/Project.pptx')));
    expect(fs.bin).toEqual([]);
    expect(childrenOf(fs, USB)).toEqual([]);
    fs = ok(remove(fs, id(fs, 'Desktop/Timetable.xlsx')));
    fs = emptyBin(fs);
    expect(fs.bin).toEqual([]);
    expect(at(fs, 'Desktop/Timetable.xlsx')).toBeUndefined();
    expect(why(remove(fs, id(fs, 'Documents')))).toBe('"Documents" is one of the computer\'s own folders and cannot be deleted here.');
  });

  it('never changes the file system it was given', () => {
    const fs = start();
    const before = JSON.stringify(fs);
    ok(remove(fs, id(fs, 'Documents/Biology.docx')));
    ok(copy(fs, id(fs, 'Documents/Old homework'), USB));
    ok(rename(fs, id(fs, 'Documents/Biology.docx'), 'B.docx'));
    expect(JSON.stringify(fs)).toBe(before);
  });

  it('says what a file is', () => {
    const fs = start();
    expect(typeOf(at(fs, 'Documents/Biology.docx') as never)).toBe('Word document');
    expect(typeOf(at(fs, 'Documents') as never)).toBe('File folder');
    expect(extensionOf('archive.tar.GZ')).toBe('gz');
    expect(extensionOf('.hidden')).toBe('');
    expect(sizeOf(46)).toBe('46 KB');
    expect(sizeOf(2150)).toBe('2.1 MB');
  });
});
