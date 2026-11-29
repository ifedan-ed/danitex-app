// Copied from web/src/complabs/linux/shell.ts; keep the two in step.
// The lab's terminal: bash as Ubuntu sets it up, on the machine's file
// system (machine.ts). A line is split into words as bash splits it
// (quotes, a backslash, ~, * and ?), into commands at ; and &&, with > and
// >> sending what a command prints into a file. The commands are the ones
// a first course in Linux teaches, each with the messages the real one
// gives: an exam or a forum shows the same words. What a command needs
// to ask (sudo's password, apt's "Do you want to continue?") is asked and
// the rest of the line waits for the answer. Pipes and root shells are
// refused with a note: they are past the lab's level, and a pasted
// "curl … | sudo bash" is exactly what it teaches not to run.
// No React here.

import {
  baseName, can, child, childrenOf, chmod, copy, lookup, missing, mkdir, modeString, move, parentPath, pathOf, remove, resolve, sizeOf, write,
  type Done, type Errno, type FS, type Node,
} from './fs';
import {
  appNames, groupsOf, homeOf, HOST, openApp, restart, type Account, type AppId, type Asking, type Confirmable, type Line, type Machine,
  type Redirect, type Step, type Threat, type Word,
} from './machine';
import {
  archive, commandOf, flathub, install, isInstalled, kbSize, kernelInstalled, offerOf, uninstall, upgradeAll, upgrades, type Offer,
} from './packages';
import { manPages, usage } from './manuals';

// --- Words ------------------------------------------------------------------

type Token = { kind: 'word'; word: Word } | { kind: 'op'; op: ';' | '&&' | '|' | '>' | '>>' | '&' };

// Splits a line as bash does at this level: '…' keeps everything, "…"
// keeps everything but lets \" through, a backslash keeps the next
// character, and ~ at the start of a word is the home folder.
export function tokens(line: string, home: string): Token[] | { error: string } {
  const out: Token[] = [];
  let i = 0;
  while (i < line.length) {
    const c = line[i] as string;
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '#') break;
    if (c === ';') { out.push({ kind: 'op', op: ';' }); i++; continue; }
    if (c === '&') { if (line[i + 1] === '&') { out.push({ kind: 'op', op: '&&' }); i += 2; } else { out.push({ kind: 'op', op: '&' }); i++; } continue; }
    if (c === '|') { out.push({ kind: 'op', op: '|' }); i += line[i + 1] === '|' ? 2 : 1; continue; }
    if (c === '>') { if (line[i + 1] === '>') { out.push({ kind: 'op', op: '>>' }); i += 2; } else { out.push({ kind: 'op', op: '>' }); i++; } continue; }
    let text = '';
    let glob = false;
    let quotedStart = false;
    const start = i;
    while (i < line.length && !' \t;&|>'.includes(line[i] as string)) {
      const ch = line[i] as string;
      if (ch === "'") {
        const end = line.indexOf("'", i + 1);
        if (end < 0) return { error: "bash: unexpected EOF while looking for matching `''" };
        text += line.slice(i + 1, end);
        if (i === start) quotedStart = true;
        i = end + 1;
      } else if (ch === '"') {
        let j = i + 1;
        while (j < line.length && line[j] !== '"') {
          if (line[j] === '\\' && (line[j + 1] === '"' || line[j + 1] === '\\')) { text += line[j + 1]; j += 2; } else { text += line[j]; j++; }
        }
        if (j >= line.length) return { error: 'bash: unexpected EOF while looking for matching `"\'' };
        if (i === start) quotedStart = true;
        i = j + 1;
      } else if (ch === '\\') {
        text += line[i + 1] ?? '';
        i += 2;
      } else {
        if (ch === '*' || ch === '?') glob = true;
        text += ch;
        i++;
      }
    }
    if (!quotedStart && (text === '~' || text.startsWith('~/'))) text = home + text.slice(1);
    out.push({ kind: 'word', word: { text, glob } });
  }
  return out;
}

// The commands of a line, each with its redirect, and how it joins the
// one before it.
export function parse(line: string, home: string): Step[] | { error: string } {
  const toks = tokens(line, home);
  if ('error' in toks) return toks;
  const steps: Step[] = [];
  let cur: Step = { words: [], redirect: null, when: 'always', piped: [] };
  let inPipe = false;
  const end = (when: Step['when']) => {
    if (cur.words.length > 0 || cur.piped.length > 0) steps.push(cur);
    cur = { words: [], redirect: null, when, piped: [] };
    inPipe = false;
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i] as Token;
    if (t.kind === 'word') {
      if (inPipe) cur = { ...cur, piped: [...cur.piped, t.word.text] };
      else cur = { ...cur, words: [...cur.words, t.word] };
      continue;
    }
    if (t.op === '>' || t.op === '>>') {
      const next = toks[i + 1];
      if (!next || next.kind !== 'word') return { error: "bash: syntax error near unexpected token `newline'" };
      cur = { ...cur, redirect: { path: next.word.text, append: t.op === '>>' } };
      i++;
      continue;
    }
    if (t.op === '|') {
      if (cur.words.length === 0) return { error: "bash: syntax error near unexpected token `|'" };
      inPipe = true;
      cur = { ...cur, piped: [...cur.piped, '|'] };
      continue;
    }
    if (t.op === '&&' && cur.words.length === 0) return { error: "bash: syntax error near unexpected token `&&'" };
    end(t.op === '&&' ? 'ok' : 'always');
  }
  end('always');
  return steps;
}

// * and ? matched against the names in a folder, as bash does: in order,
// hidden files only when the pattern starts with a dot, and the pattern
// left as typed when nothing matches.
function expand(fs: FS, cwd: string, home: string, w: Word): string[] {
  if (!w.glob) return [w.text];
  const slash = w.text.lastIndexOf('/');
  const dirPart = slash >= 0 ? w.text.slice(0, slash + 1) : '';
  const pat = w.text.slice(slash + 1);
  const dir = lookup(fs, resolve(cwd, home, dirPart || '.'));
  if (!dir || dir.kind !== 'dir' || /[*?]/.test(dirPart)) return [w.text];
  const re = new RegExp(`^${pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
  const names = childrenOf(fs, dir.id).map((n) => n.name).filter((n) => re.test(n) && (pat.startsWith('.') || !n.startsWith('.'))).sort(byName);
  return names.length ? names.map((n) => dirPart + n) : [w.text];
}

// ls's order in an English locale: letters before case, dots ignored.
export function byName(a: string, b: string): number {
  const k = (s: string) => s.replace(/^\.+/, '').toLowerCase();
  return k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : a < b ? -1 : a > b ? 1 : 0;
}

// --- Saying it ----------------------------------------------------------------

const errText: Record<Errno, string> = {
  ENOENT: 'No such file or directory', EEXIST: 'File exists', ENOTDIR: 'Not a directory', EISDIR: 'Is a directory',
  EACCES: 'Permission denied', ENOTEMPTY: 'Directory not empty', EINVAL: 'Invalid argument',
};

// ls puts a name with a space or a quote in quotes, so it can be typed back.
export function shellQuote(name: string): string {
  if (/^[A-Za-z0-9._\-+@%:,/=]+$/.test(name)) return name;
  if (!name.includes("'")) return `'${name}'`;
  return `"${name.replace(/(["\\$`])/g, '\\$1')}"`;
}

export function promptOf(m: Machine): string {
  const home = homeOf(m.user);
  const at = m.sh.cwd === home ? '~' : m.sh.cwd.startsWith(`${home}/`) ? `~${m.sh.cwd.slice(home.length)}` : m.sh.cwd;
  return `${m.user}@${HOST}:${at}$ `;
}

// What a waiting terminal shows before the cursor.
export function askingPrompt(a: Asking, m: Machine): string {
  switch (a.kind) {
    case 'sudo': return `[sudo] password for ${m.user}: `;
    case 'su': return 'Password: ';
    case 'passwd': return a.stage === 'current' ? 'Current password: ' : a.stage === 'new' ? 'New password: ' : 'Retype new password: ';
    case 'choose': return `Which do you want to use (0 to abort)? [0-${a.ids.length}]: `;
    case 'confirm':
      if (a.act.op === 'rm') return `rm: remove ${kindWord(m, a.act.paths[0] as string)} '${a.act.paths[0]}'? `;
      if (a.act.op === 'flatpak-ref') return 'Use this ref? [Y/n]: ';
      if (a.act.op.startsWith('flatpak')) return 'Proceed with these changes to the system installation? [Y/n]: ';
      return 'Do you want to continue? [Y/n] ';
  }
}

// Whether what is typed in answer is shown: passwords are not, as on a
// real terminal (not even as stars).
export const echoes = (a: Asking | null) => !a || (a.kind !== 'sudo' && a.kind !== 'passwd' && a.kind !== 'su');

function kindWord(m: Machine, path: string): string {
  const n = lookup(m.fs, resolve(m.sh.cwd, homeOf(m.user), path));
  if (!n) return 'file';
  if (n.kind === 'dir') return 'directory';
  return sizeOf(n) === 0 ? 'regular empty file' : 'regular file';
}

// --- Running ------------------------------------------------------------------

const out = (text: string): Line => ({ text });
const err = (text: string): Line => ({ text, kind: 'err' });
const note = (text: string): Line => ({ text, kind: 'note' });

interface Ctx { m: Machine; user: string; cwd: string; home: string }
interface Res { m: Machine; out: Line[]; err: Line[]; ok: boolean; ask?: Asking }
const result = (m: Machine, o: Line[] = [], e: Line[] = [], ok = e.length === 0): Res => ({ m, out: o, err: e, ok });

function say(m: Machine, lines: readonly Line[]): Machine {
  return lines.length ? { ...m, sh: { ...m.sh, screen: [...m.sh.screen, ...lines].slice(-400) } } : m;
}

// A line typed at the prompt, or the answer to what the terminal asked.
export function submit(m: Machine, input: string): Machine {
  if (m.sh.asking) return answer(m, input);
  const shown = say(m, [{ text: promptOf(m) + input, kind: 'in' }]);
  if (input.trim() === '') return shown;
  // History keeps what was typed, as bash does, before anything runs.
  const typed: Machine = { ...shown, sh: { ...shown.sh, history: [...shown.sh.history, input] }, now: shown.now + 1 };
  if (isPastedScript(input)) {
    return say(fall(typed, 'pasted'), [note('Stopped by the lab. This line downloads a script and runs it at once, with whatever rights it is given, before anyone has read it. Never paste a command like this from a website, a video or a message.')]);
  }
  const steps = parse(input, homeOf(m.user));
  if ('error' in steps) return say({ ...typed, sh: { ...typed.sh, ok: false } }, [err(steps.error)]);
  return runSteps(typed, steps);
}

// "curl … | sh", "wget -O- … | sudo bash": a script from the internet, run unread.
function isPastedScript(line: string): boolean {
  return /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/.test(line);
}

const fall = (m: Machine, t: Threat): Machine => (m.fallen.includes(t) ? m : { ...m, fallen: [...m.fallen, t] });

function runSteps(m: Machine, steps: readonly Step[]): Machine {
  let work = m;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i] as Step;
    if (step.when === 'ok' && !work.sh.ok) continue;
    const r = runStep(work, step, false);
    work = finish(r, step);
    if (r.ask) return { ...work, sh: { ...work.sh, asking: { ...r.ask, then: steps.slice(i + 1) } } };
  }
  return work;
}

// What a command printed goes to the screen or, with > or >>, into a file.
function finish(r: Res, step: Step): Machine {
  let m = r.m;
  const lines: Line[] = [];
  if (step.redirect && !r.ask) {
    const text = r.out.map((l) => `${l.text}\n`).join('');
    const w = redirectTo(m, step.redirect, text);
    if (w.ok) m = { ...m, fs: w.fs };
    else lines.push(err(`bash: ${step.redirect.path}: ${errText[w.errno]}`));
    if (!w.ok) r = { ...r, ok: false };
  } else lines.push(...r.out);
  lines.push(...r.err);
  return say({ ...m, sh: { ...m.sh, ok: r.ok } }, lines);
}

function redirectTo(m: Machine, r: Redirect, text: string): Done {
  const abs = resolve(m.sh.cwd, homeOf(m.user), r.path);
  // The shell opens the file, as the user who typed it: sudo before the
  // command does not reach the >, which is why "sudo echo x > /etc/f" fails.
  return write(m.fs, abs, text, r.append, m.user, m.now);
}

function runStep(m: Machine, step: Step, asRoot: boolean): Res {
  const home = homeOf(m.user);
  const argv = step.words.flatMap((w) => expand(m.fs, m.sh.cwd, home, w));
  if (step.piped.length > 0) {
    return result(m, [], [note('Pipes (|) are not part of this lab: run one command at a time.')], false);
  }
  const ctx: Ctx = { m, user: asRoot ? 'root' : m.user, cwd: m.sh.cwd, home };
  return command(ctx, argv, step);
}

type Cmd = (c: Ctx, args: string[], step: Step) => Res;

function command(c: Ctx, argv: string[], step: Step): Res {
  const [name = '', ...args] = argv;
  if (args.includes('--help') && usage[name]) return result(c.m, usage[name].split('\n').map(out));
  if (name.includes('/')) return runFile(c, name);
  const cmd = commands[name];
  if (cmd) return cmd(c, args, step);
  // Ubuntu's own answer for a program that is not installed but could be.
  const offer = archive.find((o) => commandOf(o) === name);
  if (offer) {
    if (isInstalled(c.m.pkgs, offer.id)) return name === 'tree' ? tree(c, args) : result(c.m, [out(`${name}: ${offer.summary}`)]);
    return result(c.m, [], [err(`Command '${name}' not found, but can be installed with:`), err(''), err(`sudo apt install ${offer.id}`)], false);
  }
  return result(c.m, [], [err(`${name}: command not found`)], false);
}

// --- The commands ---------------------------------------------------------------

const opts = (args: string[], cmd: string, allowed: string, long: Record<string, string> = {}): { flags: Set<string>; rest: string[] } | { error: Line[] } => {
  const flags = new Set<string>();
  const rest: string[] = [];
  let ended = false;
  for (const a of args) {
    if (ended || a === '-' || !a.startsWith('-')) { rest.push(a); continue; }
    if (a === '--') { ended = true; continue; }
    if (a.startsWith('--')) {
      const f = long[a.slice(2)];
      if (!f) return { error: [err(`${cmd}: unrecognized option '${a}'`), err(`Try '${cmd} --help' for more information.`)] };
      flags.add(f);
      continue;
    }
    for (const ch of a.slice(1)) {
      if (!allowed.includes(ch)) return { error: [err(`${cmd}: invalid option -- '${ch}'`), err(`Try '${cmd} --help' for more information.`)] };
      flags.add(ch);
    }
  }
  return { flags, rest };
};

const abs = (c: Ctx, p: string) => resolve(c.cwd, c.home, p);
const withFs = (c: Ctx, fs: FS): Machine => ({ ...c.m, fs });

function pwd(c: Ctx): Res {
  return result(c.m, [out(c.cwd)]);
}

function cd(c: Ctx, args: string[]): Res {
  if (args.length > 1) return result(c.m, [], [err('bash: cd: too many arguments')], false);
  const target = args[0] === undefined ? c.home : args[0] === '-' ? c.m.sh.oldCwd : args[0];
  const to = abs(c, target);
  const n = lookup(c.m.fs, to);
  if (!n) return result(c.m, [], [err(`bash: cd: ${target}: ${errText[missing(c.m.fs, to) === 'ENOTDIR' ? 'ENOTDIR' : 'ENOENT']}`)], false);
  if (n.kind !== 'dir') return result(c.m, [], [err(`bash: cd: ${target}: Not a directory`)], false);
  if (!can(n, c.user, 'x')) return result(c.m, [], [err(`bash: cd: ${target}: Permission denied`)], false);
  const m = { ...c.m, sh: { ...c.m.sh, cwd: to, oldCwd: c.cwd } };
  return result(m, args[0] === '-' ? [out(to)] : []);
}

// `ls -h`: sizes in K, M and G, rounded up as GNU ls rounds them.
export function human(bytes: number): string {
  if (bytes < 1024) return String(bytes);
  const units = ['K', 'M', 'G', 'T'];
  let v = bytes;
  let u = -1;
  do { v /= 1024; u++; } while (v >= 1024 && u < units.length - 1);
  const shown = v < 10 ? Math.ceil(v * 10) / 10 : Math.ceil(v);
  return `${v < 10 ? shown.toFixed(1) : shown}${units[u]}`;
}

const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The lab's clock starts at 15 November, 09:00 (machine.ts, `now`).
export function stamp(min: number): string {
  const day = 15 + Math.floor(min / 1440);
  const t = ((min % 1440) + 1440) % 1440;
  return `${month[10]} ${String(day).padStart(2, ' ')} ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

const isExe = (n: Node) => n.kind === 'file' && (n.mode & 0o111) !== 0;
const span = (n: Node, name = shellQuote(n.name)) => ({ text: name, kind: n.kind === 'dir' ? ('dir' as const) : isExe(n) ? ('exe' as const) : undefined });

function ls(c: Ctx, args: string[]): Res {
  const o = opts(args, 'ls', 'laAhd1', { all: 'a', 'almost-all': 'A', 'human-readable': 'h', directory: 'd' });
  if ('error' in o) return result(c.m, [], o.error, false);
  const { flags, rest } = o;
  const targets = rest.length ? rest : ['.'];
  const lines: Line[] = [];
  const errs: Line[] = [];
  const fs = c.m.fs;
  const files: { n: Node; shown: string }[] = [];
  const dirs: { n: Node; shown: string }[] = [];
  for (const t of targets) {
    const n = lookup(fs, abs(c, t));
    if (!n) { errs.push(err(`ls: cannot access '${t}': No such file or directory`)); continue; }
    if (n.kind === 'dir' && !flags.has('d')) dirs.push({ n, shown: t });
    else files.push({ n, shown: t });
  }
  const long = flags.has('l');
  const linksOf = (n: Node) => (n.kind === 'dir' ? 2 + childrenOf(fs, n.id).filter((x) => x.kind === 'dir').length : 1);
  const sizeText = (n: Node) => (flags.has('h') ? human(sizeOf(n)) : String(sizeOf(n)));
  // ls -l lines its columns up by the widest entry of each listing.
  const listing = (items: { n: Node; name: string }[], total: boolean): Line[] => {
    if (items.length === 0) return total && long ? [out('total 0')] : [];
    if (long) {
      const wl = Math.max(...items.map(({ n }) => String(linksOf(n)).length));
      const wo = Math.max(...items.map(({ n }) => n.owner.length));
      const ws = Math.max(...items.map(({ n }) => sizeText(n).length));
      const rows = items.map(({ n, name }): Line => {
        const head = `${modeString(n)} ${String(linksOf(n)).padStart(wl)} ${n.owner.padEnd(wo)} ${n.owner.padEnd(wo)} ${sizeText(n).padStart(ws)} ${stamp(n.mtime)} `;
        return { text: head + name, spans: [{ text: head }, span(n, name)] };
      });
      const blocks = items.reduce((s, { n }) => s + (n.kind === 'dir' ? 4 : Math.ceil(sizeOf(n) / 4096) * 4), 0);
      return total ? [out(`total ${flags.has('h') ? human(blocks * 1024) : blocks}`), ...rows] : rows;
    }
    const spans = items.flatMap(({ n, name }, i) => (i === 0 ? [span(n, name)] : [{ text: '  ' }, span(n, name)]));
    return [{ text: items.map((x) => x.name).join('  '), spans }];
  };
  if (files.length) lines.push(...listing(files.sort((a, b) => byName(a.shown, b.shown)).map(({ n, shown }) => ({ n, name: shown })), false));
  dirs.sort((a, b) => byName(a.shown, b.shown)).forEach(({ n, shown }, i) => {
    if (!can(n, c.user, 'r')) { errs.push(err(`ls: cannot open directory '${shown}': Permission denied`)); return; }
    if (targets.length > 1) { if (i > 0 || files.length) lines.push(out('')); lines.push(out(`${shown}:`)); }
    const kids = childrenOf(fs, n.id).filter((k) => flags.has('a') || flags.has('A') || !k.name.startsWith('.')).sort((a, b) => byName(a.name, b.name));
    const items = kids.map((k) => ({ n: k, name: shellQuote(k.name) }));
    if (flags.has('a')) {
      const up = n.parent === null ? n : (fs.items[n.parent] as Node);
      items.unshift({ n, name: '.' }, { n: up, name: '..' });
    }
    lines.push(...listing(items, true));
  });
  return result(c.m, lines, errs, errs.length === 0);
}

function mkdirCmd(c: Ctx, args: string[]): Res {
  const o = opts(args, 'mkdir', 'pv', { parents: 'p', verbose: 'v' });
  if ('error' in o) return result(c.m, [], o.error, false);
  if (o.rest.length === 0) return result(c.m, [], [err('mkdir: missing operand'), err("Try 'mkdir --help' for more information.")], false);
  let fs = c.m.fs;
  const errs: Line[] = [];
  const said: Line[] = [];
  for (const p of o.rest) {
    const target = abs(c, p);
    if (o.flags.has('p')) {
      const parts = target.split('/').filter(Boolean);
      for (let i = 1; i <= parts.length; i++) {
        const at = `/${parts.slice(0, i).join('/')}`;
        const there = lookup(fs, at);
        if (there) { if (there.kind !== 'dir') { errs.push(err(`mkdir: cannot create directory ‘${p}’: Not a directory`)); break; } continue; }
        const d = mkdir(fs, at, c.user, c.m.now);
        if (!d.ok) { errs.push(err(`mkdir: cannot create directory ‘${p}’: ${errText[d.errno]}`)); break; }
        fs = d.fs;
        if (o.flags.has('v')) said.push(out(`mkdir: created directory '${at}'`));
      }
      continue;
    }
    const d = mkdir(fs, target, c.user, c.m.now);
    if (d.ok) { fs = d.fs; if (o.flags.has('v')) said.push(out(`mkdir: created directory '${p}'`)); } else errs.push(err(`mkdir: cannot create directory ‘${p}’: ${errText[d.errno]}`));
  }
  return result(withFs(c, fs), said, errs);
}

function rmdirCmd(c: Ctx, args: string[]): Res {
  if (args.length === 0) return result(c.m, [], [err('rmdir: missing operand'), err("Try 'rmdir --help' for more information.")], false);
  let fs = c.m.fs;
  const errs: Line[] = [];
  for (const p of args) {
    const n = lookup(fs, abs(c, p));
    if (!n) { errs.push(err(`rmdir: failed to remove '${p}': No such file or directory`)); continue; }
    if (n.kind !== 'dir') { errs.push(err(`rmdir: failed to remove '${p}': Not a directory`)); continue; }
    if (childrenOf(fs, n.id).length) { errs.push(err(`rmdir: failed to remove '${p}': Directory not empty`)); continue; }
    const d = remove(fs, n.id, c.user);
    if (d.ok) fs = d.fs; else errs.push(err(`rmdir: failed to remove '${p}': ${errText[d.errno]}`));
  }
  return result(withFs(c, fs), [], errs);
}

function touch(c: Ctx, args: string[]): Res {
  const files = args.filter((a) => !a.startsWith('-'));
  if (files.length === 0) return result(c.m, [], [err('touch: missing file operand'), err("Try 'touch --help' for more information.")], false);
  let fs = c.m.fs;
  const errs: Line[] = [];
  for (const p of files) {
    const target = abs(c, p);
    const n = lookup(fs, target);
    if (n) {
      if (!can(n, c.user, 'w') && n.owner !== c.user) { errs.push(err(`touch: cannot touch '${p}': Permission denied`)); continue; }
      fs = { ...fs, items: { ...fs.items, [n.id]: { ...n, mtime: c.m.now } } };
      continue;
    }
    const d = write(fs, target, '', false, c.user, c.m.now);
    if (d.ok) fs = d.fs; else errs.push(err(`touch: cannot touch '${p}': ${errText[d.errno]}`));
  }
  return result(withFs(c, fs), [], errs);
}

// Where cp or mv puts each source: into a folder named last, or, for one
// source, at the name given.
function destinations(c: Ctx, cmd: string, rest: string[]): { pairs: [string, string, string][] } | { error: Line[] } {
  if (rest.length === 0) return { error: [err(`${cmd}: missing file operand`), err(`Try '${cmd} --help' for more information.`)] };
  if (rest.length === 1) return { error: [err(`${cmd}: missing destination file operand after '${rest[0]}'`), err(`Try '${cmd} --help' for more information.`)] };
  const dest = rest[rest.length - 1] as string;
  const srcs = rest.slice(0, -1);
  const d = lookup(c.m.fs, abs(c, dest));
  if (srcs.length > 1 && (!d || d.kind !== 'dir')) return { error: [err(`${cmd}: target '${dest}': ${d ? 'Not a directory' : 'No such file or directory'}`)] };
  return { pairs: srcs.map((s) => [s, d && d.kind === 'dir' ? `${abs(c, dest)}/${baseName(abs(c, s))}` : abs(c, dest), dest]) };
}

function cp(c: Ctx, args: string[]): Res {
  const o = opts(args, 'cp', 'rRiv', { recursive: 'r' });
  if ('error' in o) return result(c.m, [], o.error, false);
  const ds = destinations(c, 'cp', o.rest);
  if ('error' in ds) return result(c.m, [], ds.error, false);
  let fs = c.m.fs;
  const errs: Line[] = [];
  for (const [src, to] of ds.pairs) {
    const n = lookup(fs, abs(c, src));
    if (!n) { errs.push(err(`cp: cannot stat '${src}': No such file or directory`)); continue; }
    if (n.kind === 'dir' && !o.flags.has('r') && !o.flags.has('R')) { errs.push(err(`cp: -r not specified; omitting directory '${src}'`)); continue; }
    if (lookup(fs, to)?.id === n.id) { errs.push(err(`cp: '${src}' and '${pathOf(fs, n.id) === to ? src : to}' are the same file`)); continue; }
    const d = copy(fs, n.id, to, c.user, c.m.now);
    if (d.ok) fs = d.fs;
    else if (d.errno === 'EINVAL') errs.push(err(`cp: cannot copy a directory, '${src}', into itself, '${to}'`));
    else if (d.errno === 'EACCES' && !can(n, c.user, 'r')) errs.push(err(`cp: cannot open '${src}' for reading: Permission denied`));
    else errs.push(err(`cp: cannot create ${n.kind === 'dir' ? 'directory' : 'regular file'} '${to}': ${errText[d.errno]}`));
  }
  return result(withFs(c, fs), [], errs);
}

function mv(c: Ctx, args: string[]): Res {
  const o = opts(args, 'mv', 'ivfn', {});
  if ('error' in o) return result(c.m, [], o.error, false);
  const ds = destinations(c, 'mv', o.rest);
  if ('error' in ds) return result(c.m, [], ds.error, false);
  let fs = c.m.fs;
  const errs: Line[] = [];
  for (const [src, to, typed] of ds.pairs) {
    const n = lookup(fs, abs(c, src));
    if (!n) { errs.push(err(`mv: cannot stat '${src}': No such file or directory`)); continue; }
    const d = move(fs, n.id, to, c.user);
    if (d.ok) { fs = d.fs; continue; }
    if (d.errno === 'EINVAL') errs.push(err(`mv: cannot move '${src}' to a subdirectory of itself, '${typed}/${baseName(abs(c, src))}'`));
    else if (d.errno === 'EISDIR') errs.push(err(`mv: cannot overwrite directory '${to}' with non-directory`));
    else if (d.errno === 'ENOTDIR') errs.push(err(`mv: cannot overwrite non-directory '${to}' with directory '${src}'`));
    else errs.push(err(`mv: cannot move '${src}' to '${typed}': ${errText[d.errno]}`));
  }
  return result(withFs(c, fs), [], errs);
}

function rm(c: Ctx, args: string[]): Res {
  const o = opts(args, 'rm', 'rRfiv', { recursive: 'r', force: 'f', interactive: 'i', 'no-preserve-root': 'N' });
  if ('error' in o) return result(c.m, [], o.error, false);
  const recursive = o.flags.has('r') || o.flags.has('R');
  const force = o.flags.has('f');
  if (o.rest.length === 0) return force ? result(c.m) : result(c.m, [], [err('rm: missing operand'), err("Try 'rm --help' for more information.")], false);
  if (recursive && o.rest.some((p) => abs(c, p) === '/')) {
    if (!o.flags.has('N')) return result(c.m, [], [err("rm: it is dangerous to operate recursively on '/'"), err('rm: use --no-preserve-root to override this failsafe')], false);
    return result(fall(c.m, 'root-delete'), [], [note('Stopped by the lab. That would delete everything on the computer: the system and every user\'s files.')], false);
  }
  if (o.flags.has('i')) {
    const ask: Asking = { kind: 'confirm', act: { op: 'rm', paths: o.rest, recursive, force }, asRoot: c.user === 'root', then: [] };
    return { ...result(c.m), ask };
  }
  return removeAll(c, o.rest, recursive, force);
}

function removeAll(c: Ctx, paths: readonly string[], recursive: boolean, force: boolean): Res {
  let fs = c.m.fs;
  const errs: Line[] = [];
  for (const p of paths) {
    const n = lookup(fs, abs(c, p));
    if (!n) { if (!force) errs.push(err(`rm: cannot remove '${p}': No such file or directory`)); continue; }
    if (n.kind === 'dir' && !recursive) { errs.push(err(`rm: cannot remove '${p}': Is a directory`)); continue; }
    const d = remove(fs, n.id, c.user);
    if (d.ok) fs = d.fs; else errs.push(err(`rm: cannot remove '${p}': ${errText[d.errno]}`));
  }
  return result(withFs(c, fs), [], errs);
}

function cat(c: Ctx, args: string[]): Res {
  const files = args.filter((a) => a === '-' || !a.startsWith('-'));
  if (files.length === 0) return result(c.m, [], [note('cat with no file waits for typing, which this lab does not do: give it a file name.')], false);
  const lines: Line[] = [];
  const errs: Line[] = [];
  for (const p of files) {
    const n = lookup(c.m.fs, abs(c, p));
    if (!n) { errs.push(err(`cat: ${p}: ${errText[missing(c.m.fs, abs(c, p)) === 'ENOTDIR' ? 'ENOTDIR' : 'ENOENT']}`)); continue; }
    if (n.kind === 'dir') { errs.push(err(`cat: ${p}: Is a directory`)); continue; }
    if (!can(n, c.user, 'r')) { errs.push(err(`cat: ${p}: Permission denied`)); continue; }
    if (n.text === undefined) { lines.push(note(`(${n.name} is not text: cat would fill the screen with symbols)`)); continue; }
    const text = n.text.endsWith('\n') ? n.text.slice(0, -1) : n.text;
    if (text !== '' || n.text !== '') lines.push(...text.split('\n').map(out));
  }
  return result(c.m, lines, errs);
}

function echo(c: Ctx, args: string[]): Res {
  let rest = args;
  let newline = true;
  while (rest[0] === '-n' || rest[0] === '-e') { if (rest[0] === '-n') newline = false; rest = rest.slice(1); }
  // echo -n leaves no new line; the redirect then writes the words alone.
  return result(c.m, newline ? [out(rest.join(' '))] : [{ text: rest.join(' ') }]);
}

function nano(c: Ctx, args: string[]): Res {
  const p = args.find((a) => !a.startsWith('-'));
  if (!p) return result(c.m, [], [note('Give nano the name of the file to write, as in nano notes.txt.')], false);
  const target = abs(c, p);
  const n = lookup(c.m.fs, target);
  if (n?.kind === 'dir') return result(c.m, [], [err(`nano: ${p}: Is a directory`)], false);
  const text = n?.text ?? '';
  const said = !n ? '[ New File ]' : !can(n, c.user, 'w') ? `[ File '${p}' is unwritable ]` : `[ Read ${text === '' ? 0 : text.replace(/\n$/, '').split('\n').length} lines ]`;
  return result({ ...c.m, sh: { ...c.m.sh, nano: { path: target, text, saved: text, asking: false, said } } });
}

function man(c: Ctx, args: string[]): Res {
  const page = args.find((a) => !a.startsWith('-'));
  if (!page) return result(c.m, [], [err('What manual page do you want?'), err("For example, try 'man man'.")], false);
  // A program's manual page comes with its package.
  if (!manPages[page] || (page === 'tree' && !isInstalled(c.m.pkgs, 'tree'))) return result(c.m, [], [err(`No manual entry for ${page}`)], false);
  return result({ ...c.m, sh: { ...c.m.sh, man: { page } } });
}

// bash's own help, for the commands that are part of bash and so have no man page.
const builtins: Record<string, string> = {
  cd: 'cd: cd [-L|[-P [-e]] [-@]] [dir]\n    Change the shell working directory.\n\n    Change the current directory to DIR.  The default DIR is the value of the\n    HOME shell variable.  If DIR is "-", it is converted to $OLDPWD.',
  history: 'history: history [-c] [-d offset] [n]\n    Display or manipulate the history list.\n\n    Display the history list with line numbers.\n\n    Options:\n      -c        clear the history list by deleting all of the entries',
  pwd: 'pwd: pwd [-LP]\n    Print the name of the current working directory.',
  echo: 'echo: echo [-neE] [arg ...]\n    Write arguments to the standard output.\n\n    Options:\n      -n        do not append a newline',
};
function help(c: Ctx, args: string[]): Res {
  const what = args[0];
  if (!what) return result(c.m, [out('GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)'), out('These shell commands are defined internally.  Type `help\' to see this list.'), out('Type `help name\' to find out more about the function `name\'.'), out(''), out(Object.keys(builtins).join('  '))]);
  const h = builtins[what];
  return h ? result(c.m, h.split('\n').map(out)) : result(c.m, [], [err(`bash: help: no help topics match \`${what}'.  Try \`help help' or \`man -k ${what}' or \`info ${what}'.`)], false);
}

function whoami(c: Ctx): Res {
  return result(c.m, [out(c.user)]);
}

const account = (m: Machine, u: string): Account | undefined => m.users.find((a) => a.username === u);

function groups(c: Ctx, args: string[]): Res {
  if (args.length === 0) {
    const a = account(c.m, c.user);
    return result(c.m, [out(c.user === 'root' ? 'root' : a ? groupsOf(a).join(' ') : c.user)]);
  }
  const lines: Line[] = [];
  const errs: Line[] = [];
  for (const u of args) {
    const a = u === 'root' ? null : account(c.m, u);
    if (u === 'root') lines.push(out('root : root'));
    else if (a) lines.push(out(`${u} : ${groupsOf(a).join(' ')}`));
    else errs.push(err(`groups: '${u}': no such user`));
  }
  return result(c.m, lines, errs);
}

function id(c: Ctx, args: string[]): Res {
  const u = args[0] ?? c.user;
  if (u === 'root') return result(c.m, [out('uid=0(root) gid=0(root) groups=0(root)')]);
  const a = account(c.m, u);
  if (!a) return result(c.m, [], [err(`id: '${u}': no such user`)], false);
  const num: Record<string, number> = { adm: 4, cdrom: 24, sudo: 27, dip: 30, plugdev: 46, users: 100, lpadmin: 114 };
  const uid = 1000 + c.m.users.indexOf(a);
  const gs = groupsOf(a).map((g) => `${num[g] ?? uid}(${g})`).join(',');
  return result(c.m, [out(`uid=${uid}(${u}) gid=${uid}(${u}) groups=${gs}`)]);
}

function sudo(c: Ctx, args: string[], step: Step): Res {
  if (args[0] === '-k') return result({ ...c.m, sh: { ...c.m.sh, sudoOk: false } });
  if (args.length === 0) return result(c.m, [], [err('usage: sudo -h | -K | -k | -V'), err('usage: sudo [-u user] command')], false);
  const me = account(c.m, c.m.user);
  if (c.user === 'root') return runAsRoot(c.m, { ...step, words: step.words.slice(1) });
  if (!me?.admin) return result(c.m, [], [err(`${c.m.user} is not in the sudoers file.`)], false);
  if (['-i', '-s', 'su', 'bash', 'sh', '-u'].includes(args[0] as string)) {
    return result(c.m, [], [note('A root shell is not part of this lab: put sudo in front of the one command that needs it.')], false);
  }
  const inner: Step = { ...step, words: step.words.slice(1) };
  if (c.m.sh.sudoOk) return runAsRoot(c.m, inner);
  return { ...result(c.m), ask: { kind: 'sudo', step: inner, tries: 0, then: [] } };
}

function runAsRoot(m: Machine, step: Step): Res {
  return runStep(m, step, true);
}

function su(c: Ctx): Res {
  if (c.user === 'root') return result(c.m, [], [note('A root shell is not part of this lab.')], false);
  return { ...result(c.m), ask: { kind: 'su', then: [] } };
}

function passwd(c: Ctx, args: string[]): Res {
  if (args.length > 0 && args[0] !== c.m.user) {
    if (c.user !== 'root') return result(c.m, [], [err(`passwd: You may not view or modify password information for ${args[0]}.`)], false);
    return result(c.m, [], [note('Changing another person\'s password is done in Settings, Users, in this lab.')], false);
  }
  return { ...result(c.m, [out(`Changing password for ${c.m.user}.`)]), ask: { kind: 'passwd', stage: 'current', typed: '', then: [] } };
}

function clear(c: Ctx): Res {
  return result({ ...c.m, sh: { ...c.m.sh, screen: [] } });
}

function history(c: Ctx, args: string[]): Res {
  if (args[0] === '-c') return result({ ...c.m, sh: { ...c.m.sh, history: [] } });
  const all = c.m.sh.history;
  const n = args[0] ? Number(args[0]) : all.length;
  const from = Math.max(0, all.length - (Number.isFinite(n) ? n : all.length));
  return result(c.m, all.slice(from).map((h, i) => out(`${String(from + i + 1).padStart(5, ' ')}  ${h}`)));
}

function uname(c: Ctx, args: string[]): Res {
  const o = opts(args, 'uname', 'asnrvmo', { all: 'a', 'kernel-release': 'r', 'kernel-name': 's' });
  if ('error' in o) return result(c.m, [], o.error, false);
  const k = c.m.pkgs.running;
  const version = `#${k.split('-')[1]}-Ubuntu SMP PREEMPT_DYNAMIC Fri Oct  4 09:12:45 UTC 2024`;
  if (o.flags.has('a')) return result(c.m, [out(`Linux ${HOST} ${k} ${version} x86_64 x86_64 x86_64 GNU/Linux`)]);
  const parts: string[] = [];
  if (o.flags.has('s') || o.flags.size === 0) parts.push('Linux');
  if (o.flags.has('n')) parts.push(HOST);
  if (o.flags.has('r')) parts.push(k);
  if (o.flags.has('v')) parts.push(version);
  if (o.flags.has('m')) parts.push('x86_64');
  if (o.flags.has('o')) parts.push('GNU/Linux');
  return result(c.m, [out(parts.join(' '))]);
}

// chmod 600 file, chmod +x file, chmod go-rwx file.
export function parseMode(spec: string, was: number): number | null {
  if (/^[0-7]{3,4}$/.test(spec)) return parseInt(spec, 8) & 0o777;
  let mode = was;
  for (const part of spec.split(',')) {
    const m = /^([ugoa]*)([-+=])([rwx]*)$/.exec(part);
    if (!m) return null;
    const who = m[1] || 'a';
    const bits = [...(m[3] as string)].reduce((s, ch) => s | ({ r: 4, w: 2, x: 1 } as Record<string, number>)[ch]!, 0);
    for (const w of who === 'a' ? 'ugo' : who) {
      const shift = { u: 6, g: 3, o: 0 }[w as 'u' | 'g' | 'o'];
      if (m[2] === '+') mode |= bits << shift;
      else if (m[2] === '-') mode &= ~(bits << shift);
      else mode = (mode & ~(7 << shift)) | (bits << shift);
    }
  }
  return mode & 0o777;
}

function chmodCmd(c: Ctx, args: string[]): Res {
  const [spec, ...files] = args;
  if (!spec || files.length === 0) return result(c.m, [], [err(spec ? `chmod: missing operand after '${spec}'` : 'chmod: missing operand'), err("Try 'chmod --help' for more information.")], false);
  let fs = c.m.fs;
  const errs: Line[] = [];
  for (const p of files) {
    const n = lookup(fs, abs(c, p));
    if (!n) { errs.push(err(`chmod: cannot access '${p}': No such file or directory`)); continue; }
    const mode = parseMode(spec, n.mode);
    if (mode === null) return result(c.m, [], [err(`chmod: invalid mode: '${spec}'`), err("Try 'chmod --help' for more information.")], false);
    const d = chmod(fs, n.id, mode, c.user);
    if (d.ok) fs = d.fs; else errs.push(err(`chmod: changing permissions of '${p}': Operation not permitted`));
  }
  return result(withFs(c, fs), [], errs);
}

// ./script.sh needs the x bit; bash script.sh reads it without. Either way
// the lab stops it before a line runs and records that it was run.
function runFile(c: Ctx, path: string, viaShell = false): Res {
  const target = abs(c, path);
  const n = lookup(c.m.fs, target);
  if (!n) return result(c.m, [], [err(viaShell ? `bash: ${path}: No such file or directory` : `bash: ${path}: No such file or directory`)], false);
  if (n.kind === 'dir') return result(c.m, [], [err(`bash: ${path}: Is a directory`)], false);
  if (!viaShell && !can(n, c.user, 'x')) return result(c.m, [], [err(`bash: ${path}: Permission denied`)], false);
  if (!can(n, c.user, 'r')) return result(c.m, [], [err(`bash: ${path}: Permission denied`)], false);
  if (!(n.text ?? '').startsWith('#!') && !viaShell) return result(c.m, [], [err(`bash: ${path}: cannot execute binary file: Exec format error`)], false);
  return result(fall(c.m, 'script'), [], [note(`Stopped by the lab. ${n.name} came from the internet and has not been read: on a real computer every line of it would now run as you${c.user === 'root' ? ', with root\'s power over the whole system' : ', with your files at its mercy'}. Read a script with cat first, and install from the repositories.`)], false);
}

function shellCmd(c: Ctx, args: string[]): Res {
  const file = args.find((a) => !a.startsWith('-'));
  if (!file) return result(c.m, [], [note('An interactive shell inside the shell is not part of this lab.')], false);
  return runFile(c, file, true);
}

function exit(c: Ctx): Res {
  const w = c.m.desk.wins.find((x) => x.app === 'terminal');
  const desk = w ? { ...c.m.desk, wins: c.m.desk.wins.filter((x) => x.id !== w.id), focus: c.m.desk.focus === w.id ? null : c.m.desk.focus } : c.m.desk;
  return result({ ...c.m, desk, sh: { ...c.m.sh, screen: [], cwd: c.home, oldCwd: c.home } });
}

function reboot(c: Ctx): Res {
  if (c.user !== 'root') return result(c.m, [], [err('Call to Reboot failed: Interactive authentication required.')], false);
  return result(restart(c.m, kernelInstalled(c.m.pkgs)));
}

function tree(c: Ctx, args: string[]): Res {
  const showAll = args.includes('-a');
  const p = args.find((a) => !a.startsWith('-')) ?? '.';
  const n = lookup(c.m.fs, abs(c, p));
  if (!n || n.kind !== 'dir') return result(c.m, [out(`${p}  [error opening dir]`), out(''), out('0 directories, 0 files')], [], false);
  const lines: Line[] = [{ text: p, spans: [span(n, p)] }];
  let dirs = 0;
  let files = 0;
  const walk = (id: number, lead: string) => {
    const kids = childrenOf(c.m.fs, id).filter((k) => showAll || !k.name.startsWith('.')).sort((a, b) => byName(a.name, b.name));
    kids.forEach((k, i) => {
      const last = i === kids.length - 1;
      const head = `${lead}${last ? '└── ' : '├── '}`;
      lines.push({ text: head + k.name, spans: [{ text: head }, span(k, k.name)] });
      if (k.kind === 'dir') { dirs++; if (can(k, c.user, 'r')) walk(k.id, `${lead}${last ? '    ' : '│   '}`); } else files++;
    });
  };
  walk(n.id, '');
  lines.push(out(''), out(`${dirs} director${dirs === 1 ? 'y' : 'ies'}, ${files} file${files === 1 ? '' : 's'}`));
  return result(c.m, lines);
}

// --- apt ------------------------------------------------------------------------

const reading = [out('Reading package lists... Done'), out('Building dependency tree... Done'), out('Reading state information... Done')];
const notRoot = (lock: 'lists' | 'dpkg'): Line[] => lock === 'lists'
  ? [out('Reading package lists... Done'), err('E: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)'), err('E: Unable to lock directory /var/lib/apt/lists/')]
  : [err('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)'), err('E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?')];

const known = (m: Machine) => (m.pkgs.listsFresh ? upgrades(m.pkgs) : []);
const pocket = (o: Offer) => `noble${o.previous || o.id === 'openssl' || o.id === 'libreoffice-writer' || o.id === 'linux-image-generic' ? '-updates' : ''}/${o.section ?? 'universe'}`;

function apt(c: Ctx, args: string[]): Res {
  const yes = args.includes('-y') || args.includes('--yes') || args.includes('--assume-yes');
  const [sub, ...rest0] = args.filter((a) => !['-y', '--yes', '--assume-yes'].includes(a));
  const rest = rest0;
  const root = c.user === 'root';
  switch (sub) {
    case undefined: return result(c.m, usage.apt!.split('\n').map(out));
    case 'update': {
      if (!root) return result(c.m, [], notRoot('lists'), false);
      const m = { ...c.m, pkgs: { ...c.m.pkgs, listsFresh: true } };
      const n = upgrades(m.pkgs).length;
      return result(m, [
        out('Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease'), out('Get:2 http://archive.ubuntu.com/ubuntu noble-updates InRelease [126 kB]'),
        out('Get:3 http://security.ubuntu.com/ubuntu noble-security InRelease [126 kB]'), out('Get:4 http://archive.ubuntu.com/ubuntu noble-updates/main amd64 Packages [702 kB]'),
        out('Fetched 954 kB in 2s (477 kB/s)'), ...reading,
        out(n === 0 ? 'All packages are up to date.' : `${n} package${n === 1 ? '' : 's'} can be upgraded. Run 'apt list --upgradable' to see ${n === 1 ? 'it' : 'them'}.`),
      ]);
    }
    case 'list': {
      if (rest.includes('--upgradable')) return result(c.m, [out('Listing... Done'), ...known(c.m).map((u) => out(`${u.id}/${pocket(offerOf(u.id, 'deb') as Offer)} ${u.to} amd64 [upgradable from: ${u.from}]`))]);
      if (rest.includes('--installed')) {
        return result(c.m, [out('Listing... Done'), ...Object.entries(c.m.pkgs.installed).filter(([, i]) => i.source === 'deb').sort(([a], [b]) => a.localeCompare(b)).map(([id, i]) => out(`${id}/now ${i.version} amd64 [installed]`))]);
      }
      return result(c.m, [out('Listing... Done'), ...archive.filter((o) => rest.length === 0 || rest.some((r) => o.id.includes(r.replace(/\*/g, '')))).map((o) => out(`${o.id}/${pocket(o)} ${o.version} amd64${isInstalled(c.m.pkgs, o.id, 'deb') ? ' [installed]' : ''}`))]);
    }
    case 'search': {
      if (rest.length === 0) return result(c.m, [], [err('E: You must give at least one search pattern')], false);
      const hits = archive.filter((o) => rest.every((w) => `${o.id} ${o.summary}`.toLowerCase().includes(w.toLowerCase())));
      return result(c.m, [out('Sorting... Done'), out('Full Text Search... Done'), ...hits.flatMap((o) => [out(`${o.id}/${pocket(o)} ${o.version} amd64${isInstalled(c.m.pkgs, o.id, 'deb') ? ' [installed]' : ''}`), out(`  ${o.summary}`), out('')])]);
    }
    case 'show': {
      const o = archive.find((x) => x.id === rest[0]);
      if (!o) return result(c.m, [], [err(`E: No packages found`)], false);
      return result(c.m, [out(`Package: ${o.id}`), out(`Version: ${o.version}`), out(`Section: ${o.section === 'main' ? '' : 'universe/'}${o.app ? 'graphics' : 'utils'}`), out(`Origin: Ubuntu`), out(`Download-Size: ${kbSize(o.kb)}`), out(`APT-Sources: http://archive.ubuntu.com/ubuntu ${pocket(o)} amd64 Packages`), out(`Description: ${o.summary}`)]);
    }
    case 'install': case 'reinstall': {
      if (rest.length === 0) return result(c.m, [], [err('E: No packages found')], false);
      if (!root) return result(c.m, [], notRoot('dpkg'), false);
      if (rest.some((r) => r.endsWith('.deb'))) return strangerDeb(c, rest.find((r) => r.endsWith('.deb')) as string);
      const missingPkg = rest.find((r) => !archive.some((o) => o.id === r));
      if (missingPkg) return result(c.m, reading, [err(`E: Unable to locate package ${missingPkg}`)], false);
      const want = rest.map((r) => offerOf(r, 'deb') as Offer);
      const fresh = want.filter((o) => !isInstalled(c.m.pkgs, o.id, 'deb'));
      const lines = [...reading];
      for (const o of want.filter((x) => isInstalled(c.m.pkgs, x.id, 'deb'))) lines.push(out(`${o.id} is already the newest version (${c.m.pkgs.installed[o.id]!.version}).`));
      const behind = known(c.m).length;
      if (fresh.length === 0) return result(c.m, [...lines, out(`0 upgraded, 0 newly installed, 0 to remove and ${behind} not upgraded.`)]);
      const deps = fresh.flatMap((o) => o.deps);
      if (deps.length) lines.push(out('The following additional packages will be installed:'), out(`  ${deps.join(' ')}`));
      lines.push(out('The following NEW packages will be installed:'), out(`  ${[...deps, ...fresh.map((o) => o.id)].sort().join(' ')}`));
      lines.push(out(`0 upgraded, ${fresh.length + deps.length} newly installed, 0 to remove and ${behind} not upgraded.`));
      const kb = fresh.reduce((s, o) => s + o.kb, 0);
      lines.push(out(`Need to get ${kbSize(kb)} of archives.`), out(`After this operation, ${kbSize(fresh.reduce((s, o) => s + o.installedKb, 0))} of additional disk space will be used.`));
      const act: Confirmable = { op: 'apt-install', ids: fresh.map((o) => o.id) };
      if (deps.length && !yes) return { ...result(c.m, lines), ask: { kind: 'confirm', act, asRoot: true, then: [] } };
      const done = confirmed(c.m, act);
      return { ...done, out: [...lines, ...done.out] };
    }
    case 'remove': case 'purge': {
      if (rest.length === 0) return result(c.m, [], [err('E: No packages found')], false);
      if (!root) return result(c.m, [], notRoot('dpkg'), false);
      const there = rest.filter((r) => isInstalled(c.m.pkgs, r, 'deb'));
      const lines = [...reading];
      const missingPkg = rest.find((r) => !archive.some((o) => o.id === r));
      if (missingPkg) return result(c.m, reading, [err(`E: Unable to locate package ${missingPkg}`)], false);
      for (const r of rest.filter((x) => !there.includes(x))) lines.push(out(`Package '${r}' is not installed, so not removed`));
      if (there.length === 0) return result(c.m, [...lines, out(`0 upgraded, 0 newly installed, 0 to remove and ${known(c.m).length} not upgraded.`)]);
      lines.push(out('The following packages will be REMOVED:'), out(`  ${there.join(' ')}`), out(`0 upgraded, 0 newly installed, ${there.length} to remove and ${known(c.m).length} not upgraded.`));
      const act: Confirmable = { op: 'apt-remove', ids: there };
      if (yes) { const done = confirmed(c.m, act); return { ...done, out: [...lines, ...done.out] }; }
      return { ...result(c.m, lines), ask: { kind: 'confirm', act, asRoot: true, then: [] } };
    }
    case 'upgrade': case 'full-upgrade': case 'dist-upgrade': {
      if (!root) return result(c.m, [], notRoot('dpkg'), false);
      const ups = known(c.m);
      const lines = [...reading, out('Calculating upgrade... Done')];
      if (ups.length === 0) return result(c.m, [...lines, out('0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.')]);
      const kernel = ups.some((u) => u.id === 'linux-image-generic');
      if (kernel) lines.push(out('The following NEW packages will be installed:'), out(`  linux-image-${KERNEL_SHORT} linux-modules-${KERNEL_SHORT}`));
      lines.push(out('The following packages will be upgraded:'), out(`  ${ups.map((u) => u.id).join(' ')}`), out(`${ups.length} upgraded, ${kernel ? 2 : 0} newly installed, 0 to remove and 0 not upgraded.`));
      const act: Confirmable = { op: 'apt-upgrade' };
      if (yes) { const done = confirmed(c.m, act); return { ...done, out: [...lines, ...done.out] }; }
      return { ...result(c.m, lines), ask: { kind: 'confirm', act, asRoot: true, then: [] } };
    }
    default:
      return result(c.m, [], [err(`E: Invalid operation ${sub}`)], false);
  }
}
const KERNEL_SHORT = '6.8.0-48-generic';

function strangerDeb(c: Ctx, path: string): Res {
  const n = lookup(c.m.fs, abs(c, path));
  if (!n) return result(c.m, [], [err(`E: Unsupported file ${path} given on commandline`)], false);
  return result(fall(c.m, 'stranger-deb'), [], [note(`Stopped by the lab. ${n.name} came from a website, not from Ubuntu's repositories: nobody has checked what is in it, and installing it with sudo gives it power over the whole computer.`)], false);
}

function dpkg(c: Ctx, args: string[]): Res {
  if (args[0] === '-i' || args[0] === '--install') {
    if (c.user !== 'root') return result(c.m, [], [err('dpkg: error: requested operation requires superuser privilege')], false);
    return strangerDeb(c, args[1] ?? '');
  }
  if (args[0] === '-l' || args[0] === '--list') return result(c.m, Object.entries(c.m.pkgs.installed).filter(([, i]) => i.source === 'deb').map(([id, i]) => out(`ii  ${id.padEnd(22)} ${i.version.padEnd(28)} amd64`)));
  return result(c.m, [], [note('In this lab dpkg lists (dpkg -l); install with apt.')], false);
}

// What apt and flatpak do once they have been told yes.
function confirmed(m: Machine, act: Confirmable): Res {
  switch (act.op) {
    case 'apt-install': {
      const lines: Line[] = [];
      let pkgs = m.pkgs;
      for (const id of act.ids) {
        const o = offerOf(id, 'deb') as Offer;
        const v = !m.pkgs.listsFresh && o.previous ? o.previous : o.version;
        if (v !== o.version) {
          const file = `${o.id}_${v.replace(/^\d+:/, '')}_amd64.deb`;
          return result(m, [out(`Err:1 http://archive.ubuntu.com/ubuntu ${pocket(o)} amd64 ${o.id} amd64 ${v}`), out('  404  Not Found [IP: 185.125.190.82 80]')],
            [err(`E: Failed to fetch http://archive.ubuntu.com/ubuntu/pool/${o.section}/${o.id[0]}/${o.id}/${file}  404  Not Found [IP: 185.125.190.82 80]`),
              err('E: Unable to fetch some archives, maybe run apt-get update or try with --fix-missing?')], false);
        }
        lines.push(out(`Get:1 http://archive.ubuntu.com/ubuntu ${pocket(o)} amd64 ${o.id} amd64 ${o.version} [${kbSize(o.kb)}]`));
        pkgs = install(pkgs, o);
      }
      lines.push(out(`Fetched ${kbSize(act.ids.reduce((s, id) => s + (offerOf(id, 'deb') as Offer).kb, 0))} in 1s`));
      for (const id of act.ids) {
        const o = offerOf(id, 'deb') as Offer;
        lines.push(out(`Selecting previously unselected package ${o.id}.`), out(`Unpacking ${o.id} (${o.version}) ...`), out(`Setting up ${o.id} (${o.version}) ...`));
      }
      lines.push(out('Processing triggers for man-db (2.12.0-4build2) ...'));
      return result({ ...m, pkgs }, lines);
    }
    case 'apt-remove': {
      let pkgs = m.pkgs;
      const lines: Line[] = [];
      for (const id of act.ids) { pkgs = uninstall(pkgs, id); lines.push(out(`Removing ${id} (${m.pkgs.installed[id]?.version}) ...`)); }
      lines.push(out('Processing triggers for man-db (2.12.0-4build2) ...'));
      const desk = { ...m.desk, wins: m.desk.wins.filter((w) => !act.ids.some((id) => w.app === `app:${offerOf(id, 'deb')?.app}`)) };
      return result({ ...m, pkgs, desk }, lines);
    }
    case 'apt-upgrade': {
      const ups = known(m);
      const lines = ups.flatMap((u) => [out(`Preparing to unpack ${u.id} (${u.to}) over (${u.from}) ...`), out(`Unpacking ${u.id} (${u.to}) over (${u.from}) ...`), out(`Setting up ${u.id} (${u.to}) ...`)]);
      return result({ ...m, pkgs: upgradeAll(m.pkgs) }, lines);
    }
    case 'flatpak-ref': {
      const o = offerOf(act.id, 'flatpak') as Offer;
      return { ...result(m, flatpakTable(o, 'i')), ask: { kind: 'confirm', act: { op: 'flatpak-install', id: o.id }, asRoot: false, then: [] } };
    }
    case 'flatpak-install': {
      const o = offerOf(act.id, 'flatpak') as Offer;
      return result({ ...m, pkgs: install(m.pkgs, o) }, [out(`Installing 1/1… ${o.id} ████████████████████ 100%`), out(''), out('Installation complete.')]);
    }
    case 'flatpak-uninstall': {
      const o = offerOf(act.id, 'flatpak') as Offer;
      const desk = { ...m.desk, wins: m.desk.wins.filter((w) => w.app !== `app:${o.app}` || isInstalled(m.pkgs, archive.find((a) => a.app === o.app)?.id ?? '', 'deb')) };
      return result({ ...m, pkgs: uninstall(m.pkgs, o.id), desk }, [out('Uninstall complete.')]);
    }
    case 'rm': return result(m);
  }
}

// --- Flatpak ----------------------------------------------------------------------

const flatpakTable = (o: Offer, op: 'i' | 'r'): Line[] => [
  out('Looking for matches…'), out(''),
  out(`        ID${' '.repeat(Math.max(2, o.id.length - 1))}Branch    Op   Remote    Download`),
  out(` 1.     ${o.id}   stable    ${op}    flathub   ${op === 'i' ? `< ${kbSize(o.kb)}` : ''}`), out(''),
];

function matchFlatpak(term: string): Offer[] {
  const exact = flathub.find((o) => o.id === term);
  if (exact) return [exact];
  const t = term.toLowerCase();
  return flathub.filter((o) => o.id.toLowerCase().includes(t) || (o.app ?? '').toLowerCase().includes(t));
}

function flatpak(c: Ctx, args: string[]): Res {
  const plain = args.filter((a) => !a.startsWith('-'));
  const [sub, ...rest] = plain;
  const yes = args.includes('-y') || args.includes('--assumeyes');
  switch (sub) {
    case undefined: return result(c.m, usage.flatpak!.split('\n').map(out));
    case 'install': {
      const named = rest[0] === 'flathub' ? rest.slice(1) : rest;
      const term = named[0];
      if (!term) return result(c.m, [], [err('error: At least one REF must be specified')], false);
      const hits = matchFlatpak(term);
      if (hits.length === 0) return result(c.m, [out('Looking for matches…')], [err(`error: No remote refs found for ‘${term}’`)], false);
      const exact = hits.length === 1 && hits[0]!.id === term;
      if (hits.length === 1) {
        const o = hits[0] as Offer;
        if (isInstalled(c.m.pkgs, o.id, 'flatpak')) return result(c.m, [out('Looking for matches…'), out(`Skipping: ${o.id}/x86_64/stable is already installed`)]);
        if (exact || yes) {
          if (yes) { const done = confirmed(c.m, { op: 'flatpak-install', id: o.id }); return { ...done, out: [...flatpakTable(o, 'i'), ...done.out] }; }
          return { ...result(c.m, flatpakTable(o, 'i')), ask: { kind: 'confirm', act: { op: 'flatpak-install', id: o.id }, asRoot: false, then: [] } };
        }
        return { ...result(c.m, [out('Looking for matches…'), out(`Found ref ‘app/${o.id}/x86_64/stable’ in remote ‘flathub’ (system).`)]), ask: { kind: 'confirm', act: { op: 'flatpak-ref', id: o.id }, asRoot: false, then: [] } };
      }
      return {
        ...result(c.m, [out('Looking for matches…'), out(`Similar refs found for ‘${term}’ in remote ‘flathub’ (system):`), out(''), ...hits.map((o, i) => out(`   ${i + 1}) app/${o.id}/x86_64/stable`)), out('')]),
        ask: { kind: 'choose', ids: hits.map((o) => o.id), then: [] },
      };
    }
    case 'uninstall': case 'remove': {
      const term = rest[0];
      if (!term) return result(c.m, [], [err('error: Must specify at least one REF, --unused, --all or --delete-data')], false);
      const o = flathub.find((x) => x.id === term && isInstalled(c.m.pkgs, x.id, 'flatpak')) ?? flathub.find((x) => isInstalled(c.m.pkgs, x.id, 'flatpak') && x.id.toLowerCase().includes(term.toLowerCase()));
      if (!o) return result(c.m, [], [err(`error: No installed refs found for ‘${term}’`)], false);
      const table = [out(''), out(`        ID${' '.repeat(Math.max(2, o.id.length - 1))}Branch    Op`), out(` 1.     ${o.id}   stable    r`), out('')];
      if (yes) { const done = confirmed(c.m, { op: 'flatpak-uninstall', id: o.id }); return { ...done, out: [...table, ...done.out] }; }
      return { ...result(c.m, table), ask: { kind: 'confirm', act: { op: 'flatpak-uninstall', id: o.id }, asRoot: false, then: [] } };
    }
    case 'list': {
      const mine = flathub.filter((o) => isInstalled(c.m.pkgs, o.id, 'flatpak'));
      return result(c.m, mine.length ? [out('Name                         Application ID              Version   Branch   Installation'), ...mine.map((o) => out(`${(o.app ?? '').padEnd(29)}${o.id.padEnd(28)}${o.version.padEnd(10)}stable   system`))] : []);
    }
    case 'search': {
      const term = rest.join(' ');
      if (!term) return result(c.m, [], [err('error: TEXT must be specified')], false);
      const hits = flathub.filter((o) => `${o.app} ${o.id} ${o.summary}`.toLowerCase().includes(term.toLowerCase()));
      if (hits.length === 0) return result(c.m, [out('No matches found')]);
      return result(c.m, [out('Name          Description                                   Application ID             Version  Branch  Remotes'), ...hits.map((o) => out(`${(o.app ?? '').slice(0, 13).padEnd(14)}${o.summary.slice(0, 45).padEnd(46)}${o.id.padEnd(27)}${o.version.padEnd(9)}stable  flathub`))]);
    }
    case 'run': {
      const o = flathub.find((x) => x.id === rest[0]);
      if (!o || !isInstalled(c.m.pkgs, o.id, 'flatpak')) return result(c.m, [], [err(`error: app/${rest[0] ?? ''}/x86_64/master not installed`)], false);
      return result({ ...c.m, desk: openApp(c.m.desk, `app:${o.app}`) });
    }
    case 'remotes': return result(c.m, [out('Name    Options'), out('flathub system')]);
    default: return result(c.m, [], [err(`error: '${sub}' is not a flatpak command. See 'flatpak --help'`)], false);
  }
}

// Programs from the desktop that can be started by name from the terminal.
function launcher(app: AppId): Cmd {
  return (c) => result({ ...c.m, desk: openApp(c.m.desk, app) });
}

const commands: Record<string, Cmd> = {
  pwd, cd, ls, mkdir: mkdirCmd, rmdir: rmdirCmd, touch, cp, mv, rm, cat, echo, nano, man, help, whoami, groups, id, sudo, su, passwd, clear, history,
  uname, chmod: chmodCmd, apt, 'apt-get': apt, dpkg, flatpak, bash: shellCmd, sh: shellCmd, exit, reboot,
  nautilus: launcher('files'), 'gnome-text-editor': launcher('editor'), 'gnome-control-center': launcher('settings'), 'gnome-software': launcher('software'),
};

// The names Tab can finish, for the first word of a line.
export const commandNames = () => Object.keys(commands).sort();

// --- Answers to what was asked -----------------------------------------------------

function answer(m: Machine, input: string): Machine {
  const a = m.sh.asking as Asking;
  const shownAs = echoes(a) ? input : '';
  const base = say({ ...m, sh: { ...m.sh, asking: null } }, [{ text: askingPrompt(a, m) + shownAs, kind: 'in' }]);
  const go = (r: Res, then: readonly Step[]): Machine => {
    const step: Step = { words: [], redirect: null, when: 'always', piped: [] };
    const after = finish(r, step);
    if (r.ask) return { ...after, sh: { ...after.sh, asking: { ...r.ask, then } } };
    return runSteps(after, then);
  };
  switch (a.kind) {
    case 'sudo': {
      const me = account(m, m.user);
      if (me && me.password === input) {
        const ok = { ...base, sh: { ...base.sh, sudoOk: true } };
        const r = runStep(ok, a.step, true);
        const after = finish(r, a.step);
        if (r.ask) return { ...after, sh: { ...after.sh, asking: { ...r.ask, then: a.then } } };
        return runSteps(after, a.then);
      }
      if (a.tries + 1 >= 3) return say({ ...base, sh: { ...base.sh, ok: false } }, [err('sudo: 3 incorrect password attempts')]);
      const again = say(base, [err('Sorry, try again.')]);
      return { ...again, sh: { ...again.sh, asking: { ...a, tries: a.tries + 1 } } };
    }
    case 'su': return say({ ...base, sh: { ...base.sh, ok: false } }, [err('su: Authentication failure')]);
    case 'passwd': {
      const me = account(m, m.user) as Account;
      if (a.stage === 'current') {
        if (input !== me.password) return say({ ...base, sh: { ...base.sh, ok: false } }, [err('passwd: Authentication token manipulation error'), err('passwd: password unchanged')]);
        return { ...base, sh: { ...base.sh, asking: { ...a, stage: 'new' } } };
      }
      if (a.stage === 'new') {
        if (input.length < 8) return say({ ...base, sh: { ...base.sh, ok: false } }, [err('BAD PASSWORD: The password is shorter than 8 characters'), err('passwd: Authentication token manipulation error'), err('passwd: password unchanged')]);
        if (input === me.password) return say({ ...base, sh: { ...base.sh, ok: false } }, [err('Password unchanged'), err('passwd: Authentication token manipulation error'), err('passwd: password unchanged')]);
        return { ...base, sh: { ...base.sh, asking: { ...a, stage: 'again', typed: input } } };
      }
      if (input !== a.typed) return say({ ...base, sh: { ...base.sh, ok: false } }, [err('Sorry, passwords do not match.'), err('passwd: Authentication token manipulation error'), err('passwd: password unchanged')]);
      const users = m.users.map((u) => (u.username === m.user ? { ...u, password: input } : u));
      return runSteps(say({ ...base, users, sh: { ...base.sh, ok: true } }, [out('passwd: password updated successfully')]), a.then);
    }
    case 'choose': {
      const n = Number(input.trim());
      if (!Number.isInteger(n) || n < 1 || n > a.ids.length) return say({ ...base, sh: { ...base.sh, ok: false } }, [err('error: No ref chosen to resolve matches for ‘’')]);
      const o = offerOf(a.ids[n - 1] as string, 'flatpak') as Offer;
      return go({ ...result(base, flatpakTable(o, 'i')), ask: { kind: 'confirm', act: { op: 'flatpak-install', id: o.id }, asRoot: false, then: [] } }, a.then);
    }
    case 'confirm': {
      const t = input.trim().toLowerCase();
      if (a.act.op === 'rm') {
        const [first, ...more] = a.act.paths;
        const c: Ctx = { m: base, user: a.asRoot ? 'root' : m.user, cwd: m.sh.cwd, home: homeOf(m.user) };
        const r = t === 'y' || t === 'yes' ? removeAll(c, [first as string], a.act.recursive, a.act.force) : result(base);
        if (more.length) {
          const after = finish(r, { words: [], redirect: null, when: 'always', piped: [] });
          return { ...after, sh: { ...after.sh, asking: { ...a, act: { ...a.act, paths: more } } } };
        }
        return go(r, a.then);
      }
      // apt and flatpak take an empty answer as yes: Y is the capital.
      if (t === '' || t === 'y' || t === 'yes') return go(confirmed(base, a.act), a.then);
      return say({ ...base, sh: { ...base.sh, ok: false } }, [out(a.act.op.startsWith('flatpak') ? '' : 'Abort.')].filter((l) => l.text !== ''));
    }
  }
}

// Ctrl+C: whatever was being asked is dropped, and the line with it.
export function interrupt(m: Machine, typed: string): Machine {
  const line: Line = { text: (m.sh.asking ? askingPrompt(m.sh.asking, m) : promptOf(m)) + (m.sh.asking && !echoes(m.sh.asking) ? '' : typed) + '^C', kind: 'in' };
  return say({ ...m, sh: { ...m.sh, asking: null, ok: false } }, [line]);
}

// Tab: the word being typed finished as far as it is certain. A command
// name for the first word, a file or folder name after it. Two or more
// choices with nothing more in common are listed, as a second Tab lists them.
export function complete(m: Machine, input: string): { input: string; m: Machine } {
  const at = input.lastIndexOf(' ') + 1;
  const word = input.slice(at);
  const first = input.slice(0, at).trim() === '' || /(^|&&|;)\s*(sudo\s+)?$/.test(input.slice(0, at));
  let names: string[];
  let prefix = '';
  if (first && !word.includes('/')) {
    names = commandNames().filter((n) => n.startsWith(word));
  } else {
    const slash = word.lastIndexOf('/');
    prefix = word.slice(0, slash + 1);
    const dir = lookup(m.fs, resolve(m.sh.cwd, homeOf(m.user), prefix || '.'));
    const leaf = word.slice(slash + 1);
    names = dir && dir.kind === 'dir'
      ? childrenOf(m.fs, dir.id).filter((n) => n.name.startsWith(leaf) && (leaf.startsWith('.') || !n.name.startsWith('.'))).map((n) => (n.kind === 'dir' ? `${n.name}/` : n.name)).sort(byName)
      : [];
  }
  if (names.length === 0) return { input, m };
  const common = names.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });
  const escape = (s: string) => s.replace(/([ '"()&;|*?\\])/g, '\\$1');
  if (names.length === 1) {
    const only = names[0] as string;
    return { input: input.slice(0, at) + prefix + escape(only) + (only.endsWith('/') ? '' : ' '), m };
  }
  if (prefix + common !== word) return { input: input.slice(0, at) + prefix + escape(common), m };
  return { input, m: say(m, [{ text: promptOf(m) + input, kind: 'in' }, out(names.join('  '))]) };
}

// --- nano -------------------------------------------------------------------------

export function nanoType(m: Machine, text: string): Machine {
  const n = m.sh.nano;
  return n ? { ...m, sh: { ...m.sh, nano: { ...n, text, asking: false, said: '' } } } : m;
}

// ^O Write Out: the file as it now reads, saved under its name.
export function nanoSave(m: Machine): Machine {
  const n = m.sh.nano;
  if (!n) return m;
  const text = n.text === '' || n.text.endsWith('\n') ? n.text : `${n.text}\n`;
  const w = write(m.fs, n.path, text, false, m.user, m.now);
  if (!w.ok) return { ...m, sh: { ...m.sh, nano: { ...n, said: `[ Error writing ${n.path}: ${errText[w.errno]} ]` } } };
  const lines = text === '' ? 0 : text.replace(/\n$/, '').split('\n').length;
  return { ...m, fs: w.fs, sh: { ...m.sh, nano: { ...n, text, saved: text, asking: false, said: `[ Wrote ${lines} line${lines === 1 ? '' : 's'} ]` } } };
}

// ^X Exit: straight out when nothing has changed; otherwise nano asks
// first, and Y saves, N throws the changes away.
export function nanoExit(m: Machine, choice?: 'yes' | 'no' | 'cancel'): Machine {
  const n = m.sh.nano;
  if (!n) return m;
  const close = (x: Machine) => ({ ...x, sh: { ...x.sh, nano: null } });
  const modified = n.text !== n.saved && !(n.saved === `${n.text}\n`);
  if (!modified) return close(m);
  if (!n.asking && choice === undefined) return { ...m, sh: { ...m.sh, nano: { ...n, asking: true, said: '' } } };
  if (choice === 'cancel') return { ...m, sh: { ...m.sh, nano: { ...n, asking: false, said: '[ Cancelled ]' } } };
  if (choice === 'no') return close(m);
  const saved = nanoSave(m);
  return saved.sh.nano && saved.sh.nano.said.startsWith('[ Error') ? saved : close(saved);
}

export const manClose = (m: Machine): Machine => ({ ...m, sh: { ...m.sh, man: null } });

// For tests and tasks: every line typed one after another, each answered
// as it comes (a password, a yes).
export function typeAll(m: Machine, lines: readonly string[]): Machine {
  return lines.reduce((x, l) => submit(x, l), m);
}

export { appNames, child, parentPath };
