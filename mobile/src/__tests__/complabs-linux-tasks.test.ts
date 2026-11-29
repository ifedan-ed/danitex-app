// Ported from web/src/complabs/linux/tasks.test.ts (vitest to jest); keep the two in step.
import { checkTask } from '@/features/labs/computer/task';
import { aboutQuestions, draw, safetyQuestions } from '@/features/labs/computer/linux/about';
import {
  addAccount, authOk, lock, newFolder, openFolder, paste, rename, restoreItem, setAccess, setAdmin, setSettings, showHidden, storeInstall, trash, trashList, unlock, updateAll,
  emptyTrash, restartNow,
} from '@/features/labs/computer/linux/actions';
import { lookup } from '@/features/labs/computer/linux/fs';
import { goWorkspace, moveToWorkspace, openApp, pin, toggleMax, closeWin, unpin, winOf, type AppId, type Machine } from '@/features/labs/computer/linux/machine';
import { offerOf, type Offer } from '@/features/labs/computer/linux/packages';
import { nanoExit, nanoSave, typeAll } from '@/features/labs/computer/linux/shell';
import { guided, masteryRound, PASSWORD, practice, type Task } from '@/features/labs/computer/linux/tasks';

// Every task is not done at the start and is done by a written solution,
// whichever program it is done in; the near misses a learner makes do
// not pass (a copy for a move, rm for the Trash, a script run, a kernel
// installed but not restarted into).

const H = '/home/ada';
const sh = (...lines: string[]) => (m: Machine) => typeAll(m, lines);
const id = (m: Machine, p: string) => { const n = lookup(m.fs, p); if (!n) throw new Error(`nothing at ${p}`); return n.id; };
const ok = (r: { ok: true; m: Machine } | { ok: false; why: string }): Machine => { if (!r.ok) throw new Error(r.why); return r.m; };
const desk = (f: (d: Machine['desk']) => Machine['desk']) => (m: Machine): Machine => ({ ...m, desk: f(m.desk) });
const win = (m: Machine, a: AppId) => winOf(m.desk, a)!.id;
const answer = (text: string) => (m: Machine): Machine => ({ ...m, answer: text });
const quizRight = (m: Machine): Machine => ({ ...m, quiz: m.quiz && { ...m.quiz, chosen: Object.fromEntries(m.quiz.questions.map((q) => [q.id, q.right])) } });
const then = (...fs: ((m: Machine) => Machine)[]) => (m: Machine) => fs.reduce((x, f) => f(x), m);
const mv = (from: string, to: string) => (m: Machine) => ok(paste(m, [id(m, from)], 'cut', to));
const cpTo = (from: string, to: string) => (m: Machine) => ok(paste(m, [id(m, from)], 'copy', to));
const mkd = (at: string, name: string) => (m: Machine) => ok(newFolder(m, at, name));
const binIt = (p: string) => (m: Machine) => ok(trash(m, [id(m, p)]));
const restoreName = (name: string) => (m: Machine) => ok(restoreItem(m, trashList(m).find((n) => n.name === name)!.id));
const store = (o: Offer | undefined) => (m: Machine) => storeInstall(m, o!);
const user = (name: string, username: string, password: string) => (m: Machine) => {
  expect(authOk(m, PASSWORD)).toBe(true);
  return ok(addAccount(m, { name, username, admin: false, password, again: password }));
};
const toWs2 = (a: AppId) => (m: Machine) => ({ ...m, desk: moveToWorkspace(m.desk, win(m, a), 1) });

const solutions: Record<string, (m: Machine) => Machine> = {
  'd-activities': desk((d) => openApp({ ...d, view: 'overview', search: 'term' }, 'terminal')),
  'd-grid': desk((d) => openApp({ ...d, view: 'apps' }, 'editor')),
  'd-pin': desk((d) => pin(d, 'terminal')),
  'd-windows': (m) => then(desk((d) => toggleMax(d, win(m, 'files'))), desk((d) => closeWin(d, win(m, 'editor'))))(m),
  'd-workspace': toWs2('editor'),
  'd-settings': (m) => setSettings(m, { style: 'dark', clock24: true }),
  'dp-revision': then(desk((d) => pin(openApp(d, 'terminal'), 'terminal')), desk((d) => openApp(d, 'files')), desk((d) => openApp(d, 'editor')), toWs2('editor'), (m) => setSettings(m, { style: 'dark' })),
  'dp-dock': then(desk((d) => unpin(d, 'software')), (m) => setSettings(m, { dockPosition: 'bottom', dockAutohide: true }), desk((d) => openApp(d, 'settings')), (m) => ({ ...m, desk: toggleMax(m.desk, win(m, 'settings')) })),

  'f-open': (m) => ok(openFolder(m, `${H}/Documents`)),
  'f-new': mkd(`${H}/Documents`, 'SS2'),
  'f-rename': (m) => ok(rename(m, id(m, `${H}/Downloads/IMG_2041.jpg`), 'science-fair.jpg')),
  'f-move': mv(`${H}/Downloads/song.mp3`, `${H}/Music`),
  'f-usb': cpTo(`${H}/Documents/timetable.pdf`, '/media/ada/USB-DRIVE'),
  'f-trash': binIt(`${H}/Documents/draft.txt`),
  'f-restore': restoreName('admission-letter.pdf'),
  'f-hidden': (m) => showHidden(ok(openFolder(m, H)), true),
  'f-perm': then((m) => ok(setAccess(m, id(m, `${H}/Documents/marks.txt`), 'group', 'none')), (m) => ok(setAccess(m, id(m, `${H}/Documents/marks.txt`), 'others', 'none'))),
  'fp-organise': then(mkd(`${H}/Documents`, 'Term1'), mkd(`${H}/Documents/Term1`, 'Maths'), mkd(`${H}/Documents/Term1`, 'Physics'),
    mv(`${H}/Documents/maths-notes.txt`, `${H}/Documents/Term1/Maths`), mv(`${H}/Documents/physics-notes.txt`, `${H}/Documents/Term1/Physics`), answer(`${H}/Documents/Term1/Physics/physics-notes.txt`)),
  'fp-backup': then(mkd('/media/ada/USB-DRIVE', 'Backup'), (m) => ok(paste(m, [id(m, `${H}/Documents/timetable.pdf`), id(m, `${H}/Documents/waec-syllabus.pdf`)], 'copy', '/media/ada/USB-DRIVE/Backup'))),
  'fp-clean': then(restoreName('admission-letter.pdf'), binIt(`${H}/Downloads/setup.tmp`), binIt(`${H}/Downloads/cache.tmp`), emptyTrash),

  't-pwd': answer(H),
  't-cd': sh('cd Documents', 'cd Projects'),
  't-ls': answer('1980000'),
  't-mkdir': sh('mkdir -p website/css'),
  't-echo': sh('echo "Unity College, Ibadan" > school.txt'),
  't-append': sh('echo "Ubuntu is a distribution." >> notes.txt'),
  't-cp': sh('cd Documents', 'cp report.txt report-backup.txt'),
  't-mv': sh('mv Downloads/*.jpg Pictures/'),
  't-rm': sh('rm -r old-project'),
  't-nano': (m) => typeAll(m, ['nano todo.txt']),
  't-help': answer('-h'),
  't-sudo': sh('mkdir /opt/school', 'sudo mkdir /opt/school', PASSWORD),
  'tp-tidy': sh('mkdir Pictures/Photos && mv Downloads/*.jpg Pictures/Photos', 'rm Downloads/*.tmp'),
  'tp-private': sh('echo Kernel > Documents/os.txt', 'echo Shell >> Documents/os.txt', 'echo Desktop >> Documents/os.txt', 'chmod 600 Documents/os.txt'),
  'tp-backup': sh('cp -r project /media/ada/USB-DRIVE/project-backup'),

  's-store': store(offerOf('vlc', 'deb')),
  's-apt': sh('sudo apt update', PASSWORD, 'sudo apt install tree'),
  's-flatpak': sh('flatpak install flathub org.gimp.GIMP', 'y'),
  's-remove': sh('sudo apt remove cowsay', PASSWORD, 'y'),
  's-updates': updateAll,
  'sp-gcompris': store(offerOf('org.kde.gcompris', 'flatpak')),
  'sp-two': sh('sudo apt install stellarium', PASSWORD, 'y', 'flatpak install flathub org.gnome.Chess', 'y', 'sudo apt remove vlc', 'y'),
  'sp-gimp': sh('sudo apt update', PASSWORD, 'sudo apt install gimp', 'y'),

  'u-add': user('Tunde Bello', 'tunde', 'Ogun-River-19'),
  'u-standard': (m) => ok(setAdmin(m, 'femi', false)),
  'u-lock': (m) => setSettings(m, { blankMinutes: 5, autoLock: true, lockDelayMinutes: 0 }),
  'u-locknow': lock,
  'u-kernel': sh('sudo apt update && sudo apt upgrade -y', PASSWORD, 'sudo reboot'),
  'u-judge': quizRight,
  'up-chidi': then(user('Chidi Okeke', 'chidi', 'Udi-Hills-22'), (m) => setSettings(m, { blankMinutes: 3, autoLock: true })),
  'up-passwd': sh('passwd', PASSWORD, 'Mango-Tree-27', 'Mango-Tree-27'),
  'up-judge': quizRight,

  'a-kernel-distro': quizRight, 'a-history': quizRight, 'a-types': quizRight, 'ap-mixed': quizRight, 'ap-families': quizRight,
  'a-uname': answer('6.8.0-45-generic'),
  'a-release': answer('debian'),

  'm-desk-1': then(desk((d) => pin(openApp(d, 'terminal'), 'terminal')), desk((d) => goWorkspace(d, 1)), desk((d) => openApp(d, 'files')), (m) => setSettings(m, { clock24: true })),
  'm-desk-2': (m) => then(toWs2('editor'), (x) => ({ ...x, desk: toggleMax(x.desk, win(x, 'editor')) }), desk((d) => unpin(d, 'settings')), (x) => setSettings(x, { style: 'dark' }))(m),
  'm-desk-3': (m) => then(desk((d) => closeWin(pin(d, 'terminal'), win(m, 'terminal'))), (x) => setSettings(x, { dockPosition: 'right' }), desk((d) => openApp(d, 'files')), desk((d) => openApp(goWorkspace(d, 1), 'editor')))(m),
  'm-files-1': then(mkd(`${H}/Documents`, 'Exams'), mv(`${H}/Documents/waec-syllabus.pdf`, `${H}/Documents/Exams`), cpTo(`${H}/Documents/Exams/waec-syllabus.pdf`, '/media/ada/USB-DRIVE'),
    (m) => ok(setAccess(m, id(m, `${H}/Documents/marks.txt`), 'group', 'none')), (m) => ok(setAccess(m, id(m, `${H}/Documents/marks.txt`), 'others', 'none'))),
  'm-files-2': then(restoreName('admission-letter.pdf'), mv(`${H}/Documents/admission-letter.pdf`, `${H}/Desktop`), (m) => ok(rename(m, id(m, `${H}/Downloads/IMG_2042.jpg`), 'prize-day.jpg')), mv(`${H}/Downloads/prize-day.jpg`, `${H}/Pictures`), emptyTrash),
  'm-files-3': then(mkd('/media/ada/USB-DRIVE', 'Notes'), cpTo(`${H}/Documents/maths-notes.txt`, '/media/ada/USB-DRIVE/Notes'), cpTo(`${H}/Documents/physics-notes.txt`, '/media/ada/USB-DRIVE/Notes'), binIt(`${H}/Documents/draft.txt`), answer('/media/ada/USB-DRIVE/Notes/maths-notes.txt')),
  'm-term-1': sh('mkdir Documents/Photos', 'mv Downloads/*.jpg Documents/Photos', 'echo Revise databases >> todo.txt', 'rm -rf old-project'),
  'm-term-2': sh('mkdir -p website/css', "echo '<h1>Welcome</h1>' > website/index.html", 'cp notes.txt website', 'sudo mkdir /opt/website', PASSWORD),
  'm-term-3': sh('rm Downloads/*.tmp', 'cp -r project /media/ada/USB-DRIVE/site', 'echo 4417 > secret.txt', 'chmod go-rwx secret.txt'),
  'm-soft-1': sh('sudo apt update', PASSWORD, 'sudo apt install inkscape', 'y', 'flatpak install flathub org.videolan.VLC', 'y'),
  'm-soft-2': sh('sudo apt update', PASSWORD, 'sudo apt upgrade', 'y', 'sudo apt install geany', 'y', 'sudo apt remove cowsay', 'y'),
  'm-soft-3': then(store(offerOf('gimp', 'deb')), store(offerOf('org.stellarium.Stellarium', 'flatpak'))),
  'm-users-1': then(user('Ngozi Eze', 'ngozi', 'Zuma-Rock-08'), (m) => setSettings(m, { blankMinutes: 2, autoLock: true, lockDelayMinutes: 0 }), lock),
  'm-users-2': then((m) => ok(setAdmin(m, 'femi', false)), updateAll, restartNow),
  'm-users-3': then(sh('passwd', PASSWORD, 'Iroko-Tree-31', 'Iroko-Tree-31'), (m) => setSettings(m, { autoLock: true }), sh('sudo apt update', 'Iroko-Tree-31', 'sudo apt -y upgrade')),
};

// nano's work goes through its own keys, not a typed line.
function finishNano(m: Machine): Machine {
  const n = m.sh.nano!;
  return { ...m, sh: { ...m.sh, nano: { ...n, text: n.text.replace('Revise number bases', 'Revise the kernel') } } };
}

const every: Task[] = [
  ...Object.values(guided).flat(), ...Object.values(practice).flat(),
  ...[0, 1, 2].flatMap((s) => masteryRound(s)),
];

function solve(t: Task): Machine {
  const m = t.start();
  if (t.id.startsWith('m-quiz')) return quizRight(m);
  if (t.id.startsWith('m-kernel')) return answer(m.pkgs.running)(m);
  const f = solutions[t.id];
  if (!f) throw new Error(`no solution for ${t.id}`);
  const after = f(m);
  return t.id === 't-nano' ? nanoExit(nanoSave(finishNano(after))) : after;
}

describe('every task', () => {
  const seen = new Set<string>();
  for (const t of every) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    it(`${t.id}: not done at the start, done by its solution`, () => {
      expect(checkTask(t, t.start()).done).toBe(false);
      const r = checkTask(t, solve(t));
      expect(r.conditions.filter((c) => !c.met).map((c) => c.says)).toEqual([]);
    });
  }
  it('has a written solution for every task there is', () => {
    expect(every.filter((t) => !t.id.startsWith('m-quiz') && !t.id.startsWith('m-kernel') && !solutions[t.id]).map((t) => t.id)).toEqual([]);
  });
});

const task = (tid: string) => every.find((t) => t.id === tid)!;
const done = (tid: string, f: (m: Machine) => Machine) => checkTask(task(tid), f(task(tid).start())).done;

describe('near misses', () => {
  it('a copy does not pass for a move; a moved file does not pass for a copy', () => {
    expect(done('f-move', then(cpTo(`${H}/Downloads/song.mp3`, `${H}/Music`)))).toBe(false);
    expect(done('f-usb', then(mv(`${H}/Documents/timetable.pdf`, '/media/ada/USB-DRIVE')))).toBe(false);
    expect(done('t-cp', sh('mv Documents/report.txt Documents/report-backup.txt'))).toBe(false);
  });
  it('rm does not pass where the Trash is asked for', () => {
    expect(done('f-trash', sh('rm Documents/draft.txt'))).toBe(false);
  });
  it('a file given the right name but made anew is not the same file', () => {
    expect(done('f-rename', sh('rm Downloads/IMG_2041.jpg', 'touch Downloads/science-fair.jpg'))).toBe(false);
  });
  it('> where >> was asked loses the first line', () => {
    expect(done('t-append', sh('echo "Ubuntu is a distribution." > notes.txt'))).toBe(false);
  });
  it('private means the group too, not only others', () => {
    expect(done('f-perm', (m) => ok(setAccess(m, id(m, `${H}/Documents/marks.txt`), 'others', 'none')))).toBe(false);
    expect(done('tp-private', sh('echo Kernel > Documents/os.txt', 'echo Shell >> Documents/os.txt', 'echo Desktop >> Documents/os.txt', 'chmod o-r Documents/os.txt'))).toBe(false);
  });
  it('the mv that catches the songs as well is not the task', () => {
    expect(done('tp-tidy', sh('mkdir Pictures/Photos', 'mv Downloads/* Pictures/Photos'))).toBe(false);
  });
  it('rm -r of both folders fails the "keep project"', () => {
    expect(done('t-rm', sh('rm -r old-project project'))).toBe(false);
  });
  it('running the installer fails the safe install even when GCompris is then installed', () => {
    expect(done('sp-gcompris', then(sh('bash Downloads/free-games-installer.sh'), store(offerOf('org.kde.gcompris', 'flatpak'))))).toBe(false);
  });
  it('GIMP from Flathub does not pass for GIMP from the repositories', () => {
    expect(done('sp-gimp', sh('flatpak install flathub org.gimp.GIMP', 'y'))).toBe(false);
  });
  it('the new kernel installed is not the new kernel running until a restart', () => {
    expect(done('u-kernel', sh('sudo apt update && sudo apt upgrade -y', PASSWORD))).toBe(false);
  });
  it('an administrator account does not pass for a standard one', () => {
    expect(done('u-add', (m) => ok(addAccount(m, { name: 'Tunde Bello', username: 'tunde', admin: true, password: 'Ogun-River-19', again: 'Ogun-River-19' })))).toBe(false);
  });
  it('the kernel check wants this machine\'s kernel, which differs between attempts', () => {
    const [a, b] = [masteryRound(0), masteryRound(1)].map((r) => r.find((t) => t.id.startsWith('m-kernel'))!);
    expect(a!.start().pkgs.running).not.toBe(b!.start().pkgs.running);
    expect(checkTask(b!, answer(a!.start().pkgs.running)(b!.start())).done).toBe(false);
  });
  it('a quiz with one wrong answer is not done', () => {
    const t = task('a-history');
    const m = quizRight(t.start());
    const q = m.quiz!.questions[0]!;
    expect(checkTask(t, { ...m, quiz: { ...m.quiz!, chosen: { ...m.quiz!.chosen, [q.id]: q.options.find((o) => o !== q.right)! } } }).done).toBe(false);
  });
});

describe('the check', () => {
  it('has one task from each part and different work at each retake', () => {
    const r = masteryRound(0);
    expect(r.map((t) => t.part)).toEqual(['desktop', 'files', 'terminal', 'software', 'users', 'about', 'about']);
    expect(masteryRound(1).map((t) => t.id)).not.toEqual(r.map((t) => t.id));
  });
  it('draws its questions from both pools', () => {
    const q = masteryRound(4).at(-1)!.start().quiz!.questions;
    expect(q.filter((x) => aboutQuestions.includes(x))).toHaveLength(5);
    expect(q.filter((x) => safetyQuestions.includes(x))).toHaveLength(3);
    expect(draw([1, 2, 3, 4], 4, 9).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('the programs', () => {
  it('Files refuses a name in use, a slash, and another user\'s folder', () => {
    const m = task('f-new').start();
    expect(newFolder(m, `${H}/Documents`, 'marks.txt')).toEqual({ ok: false, why: 'The name “marks.txt” is already used in this location. Please use a different name.' });
    expect(newFolder(m, `${H}/Documents`, 'a/b')).toEqual({ ok: false, why: 'Folder names cannot contain “/”.' });
    const withTunde = ok(addAccount(m, { name: 'Tunde', username: 'tunde', admin: false, password: 'Ogun-River-19', again: 'Ogun-River-19' }));
    expect(openFolder(withTunde, '/home/tunde').ok).toBe(false);
  });
  it('a copy pasted where the name is taken is named (copy)', () => {
    const m = cpTo(`${H}/Documents/marks.txt`, `${H}/Documents`)(task('f-new').start());
    expect(lookup(m.fs, `${H}/Documents/marks (copy).txt`)).toBeDefined();
  });
  it('a deleted file on the USB drive is gone for good, not in the Trash', () => {
    const m = then(cpTo(`${H}/Documents/marks.txt`, '/media/ada/USB-DRIVE'), binIt('/media/ada/USB-DRIVE/marks.txt'))(task('f-new').start());
    expect(lookup(m.fs, '/media/ada/USB-DRIVE/marks.txt')).toBeUndefined();
    expect(trashList(m)).toEqual([]);
  });
  it('Settings refuses a short password, passwords that differ, a username taken, and the last administrator', () => {
    const m = task('u-add').start();
    expect(addAccount(m, { name: 'T', username: 'tunde', admin: false, password: 'short', again: 'short' })).toEqual({ ok: false, why: 'The password is too short' });
    expect(addAccount(m, { name: 'T', username: 'tunde', admin: false, password: 'Ogun-River-19', again: 'Ogun-River-20' })).toEqual({ ok: false, why: 'The passwords do not match' });
    expect(addAccount(m, { name: 'T', username: 'ada', admin: false, password: 'Ogun-River-19', again: 'Ogun-River-19' }).ok).toBe(false);
    expect(addAccount(m, { name: 'T', username: 'Tunde', admin: false, password: 'Ogun-River-19', again: 'Ogun-River-19' }).ok).toBe(false);
    expect(setAdmin(m, 'ada', false).ok).toBe(false);
    expect(authOk(m, 'wrong')).toBe(false);
  });
  it('the lock screen opens with the password only', () => {
    const m = lock(task('u-locknow').start());
    expect(unlock(m, 'wrong').ok).toBe(false);
    expect(ok(unlock(m, PASSWORD)).locked).toBe(false);
  });
  it('a restart closes the windows and starts a fresh terminal', () => {
    const m = restartNow(typeAll(task('t-cd').start(), ['cd Documents']));
    expect(m.desk.wins).toEqual([]);
    expect(m.sh.cwd).toBe(H);
  });
});
