// Copied from web/src/complabs/safety/password.ts; keep the two in step.
// Passwords: a strength judgement from plain rules, and the time to crack
// worked out from the search space an attacker really has to try. An
// attacker does not try every string of characters in turn: a name, a year,
// a common word or a run along the keyboard is tried long before random
// letters, so each such piece counts as one guess from a short list, and
// only the rest counts as random characters. That is the honest number.
// No React here: the screens and the tests share these rules.

import type { Cond, LabTask } from '../task';

// Facts about a person that anyone who knows them, or reads their
// profile, would try first.
export interface Facts { name: string; surname: string; born: number; extras: readonly string[]; about: string }
export interface Used { site: string; password: string }

// An attacker with a stolen file of password hashes and a gaming graphics
// card tries about ten billion guesses a second against a fast hash.
export const GUESSES_PER_SECOND = 1e10;

const POOLS = { lower: 26, upper: 26, digit: 10, symbol: 33 } as const;
export type CharKind = keyof typeof POOLS;
export const kindLabel: Record<CharKind, string> = { lower: 'small letters', upper: 'capitals', digit: 'digits', symbol: 'symbols' };

export function kindsIn(pw: string): Record<CharKind, boolean> {
  return { lower: /[a-z]/.test(pw), upper: /[A-Z]/.test(pw), digit: /[0-9]/.test(pw), symbol: /[^A-Za-z0-9]/.test(pw) };
}

// Characters to choose from for each place: the size of every kind used.
export function poolOf(pw: string): number {
  const k = kindsIn(pw);
  return (Object.keys(POOLS) as CharKind[]).reduce((n, c) => n + (k[c] ? POOLS[c] : 0), 0);
}

// Common words and passwords, as an attacker's list starts. Kept short
// here; a real list has millions, which the cost below allows for.
export const common: readonly string[] = [
  'password', 'passw', 'qwerty', 'letmein', 'welcome', 'admin', 'iloveyou', 'love', 'monkey', 'dragon', 'sunshine', 'princess', 'football', 'soccer', 'master',
  'shadow', 'superman', 'batman', 'freedom', 'whatever', 'trust', 'hello', 'secret', 'money', 'jesus', 'god', 'christ', 'blessing', 'favour', 'favor', 'grace',
  'mercy', 'peace', 'success', 'victory', 'glory', 'praise', 'faith', 'hope', 'nigeria', 'naija', 'lagos', 'abuja', 'kano', 'ibadan', 'enugu', 'arsenal', 'chelsea',
  'barca', 'madrid', 'united', 'liverpool', 'messi', 'ronaldo', 'school', 'student', 'computer', 'mother', 'father', 'family', 'baby', 'angel', 'queen', 'king',
  'prince', 'lover', 'sweet', 'honey', 'sugar', 'happy', 'smile', 'star', 'tiger', 'lion', 'eagle', 'rain', 'moon', 'flower', 'rose', 'apple', 'mango', 'orange',
  'banana', 'summer', 'winter', 'game', 'gamer', 'music', 'dance', 'phone', 'data', 'wifi', 'internet', 'google', 'facebook', 'whatsapp', 'instagram', 'tiktok',
  'samsung', 'iphone', 'test', 'pass', 'login', 'user', 'guest', 'default', 'changeme', 'house', 'home', 'water', 'fire', 'gold', 'silver', 'black', 'white',
  'blue', 'green', 'pink', 'power', 'super', 'magic', 'life', 'world', 'friend', 'girl', 'woman',
];

// How many guesses each kind of piece costs an attacker, as a power of ten.
const COST = {
  personal: Math.log10(20), // the few facts about you, tried first
  word: Math.log10(3e4), // a list of the commonest words and passwords
  year: Math.log10(150), // any year from 1900 to 2049
  run: Math.log10(200), // a run along the keyboard or the alphabet, either way
  variant: Math.log10(2), // with a capital, or with letters swapped for look-alike digits
};

// Letters people swap for look-alike digits and signs; an attacker swaps
// them back.
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
const unleet = (s: string, one: 'i' | 'l') => [...s.toLowerCase()].map((c) => (c === '1' ? one : (LEET[c] ?? c))).join('');

const RUNS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export type PieceKind = 'personal' | 'word' | 'year' | 'run' | 'repeat' | 'random';
export interface Piece { kind: PieceKind; text: string; cost: number }

interface Match { from: number; to: number; kind: PieceKind; cost: number }

function matchesOf(pw: string, facts: Facts | undefined): Match[] {
  const out: Match[] = [];
  const lower = pw.toLowerCase();
  const forms = [lower, unleet(pw, 'i'), unleet(pw, 'l')];
  // A capital, or a letter swapped for a look-alike, doubles the guesses
  // for that piece: an attacker tries those forms of each word too.
  const variant = (w: string, from: number, to: number) => {
    const part = pw.slice(from, to);
    return (/[A-Z]/.test(part) ? COST.variant : 0) + (part.toLowerCase() !== w ? COST.variant : 0);
  };
  const words = (list: readonly string[], kind: PieceKind, base: number) => {
    for (const w of list) {
      if (w.length < 3) continue;
      for (const form of forms) {
        for (let at = form.indexOf(w); at >= 0; at = form.indexOf(w, at + 1)) out.push({ from: at, to: at + w.length, kind, cost: base + variant(w, at, at + w.length) });
      }
    }
  };
  if (facts) words(factWords(facts), 'personal', COST.personal);
  words(common, 'word', COST.word);
  for (const m of pw.matchAll(/(19|20)\d\d/g)) out.push({ from: m.index, to: m.index + 4, kind: 'year', cost: COST.year });
  // Runs: three or more characters each next to the one before on a row of
  // the keyboard or in the alphabet, either way.
  for (const row of RUNS) {
    for (const seq of [row, [...row].reverse().join('')]) {
      for (let i = 0; i < lower.length; i++) {
        let j = i;
        while (j + 1 < lower.length && seq.includes(lower.slice(i, j + 2))) j++;
        if (j - i + 1 >= 3) out.push({ from: i, to: j + 1, kind: 'run', cost: COST.run });
      }
    }
  }
  for (const m of pw.matchAll(/(.)\1{2,}/g)) out.push({ from: m.index, to: m.index + m[0].length, kind: 'repeat', cost: Math.log10(poolOf(pw) * m[0].length) });
  return out;
}

export function factWords(f: Facts): string[] {
  return [f.name, f.surname, String(f.born), ...f.extras].map((x) => x.toLowerCase()).filter((x) => x.length >= 3);
}

// The cheapest way for an attacker to cover the whole password with
// pieces: each character either random from the pool, or part of a piece.
export function piecesOf(pw: string, facts?: Facts): Piece[] {
  const pool = poolOf(pw);
  const each = pool > 0 ? Math.log10(pool) : 0;
  const ms = matchesOf(pw, facts);
  const best: { cost: number; from: number; m?: Match }[] = [{ cost: 0, from: -1 }];
  for (let j = 1; j <= pw.length; j++) {
    let b = { cost: (best[j - 1] as { cost: number }).cost + each, from: j - 1 } as { cost: number; from: number; m?: Match };
    for (const m of ms) {
      if (m.to !== j) continue;
      const c = (best[m.from] as { cost: number }).cost + m.cost;
      if (c < b.cost) b = { cost: c, from: m.from, m };
    }
    best[j] = b;
  }
  const pieces: Piece[] = [];
  for (let j = pw.length; j > 0;) {
    const b = best[j] as { cost: number; from: number; m?: Match };
    const text = pw.slice(b.from, j);
    if (b.m) pieces.unshift({ kind: b.m.kind, text, cost: b.m.cost });
    else if (pieces[0]?.kind === 'random') pieces[0] = { kind: 'random', text: text + pieces[0].text, cost: pieces[0].cost + each };
    else pieces.unshift({ kind: 'random', text, cost: each });
    j = b.from;
  }
  return pieces;
}

export type Verdict = 'Very weak' | 'Weak' | 'Fair' | 'Strong';

export interface Judgement {
  length: number;
  kinds: Record<CharKind, boolean>;
  pool: number;
  pieces: Piece[];
  // Powers of ten: the guesses to try every possibility, if it were random
  // and as it really is; and the seconds an attacker needs on average (half
  // the guesses, at the rate above).
  randomGuesses: number;
  guesses: number;
  seconds: number;
  reusedOn?: string;
  problems: string[];
  verdict: Verdict;
}

export function judge(pw: string, facts?: Facts, used: readonly Used[] = []): Judgement {
  const kinds = kindsIn(pw);
  const pool = poolOf(pw);
  const pieces = piecesOf(pw, facts);
  const guesses = pieces.reduce((n, p) => n + p.cost, 0);
  const randomGuesses = pw.length * (pool ? Math.log10(pool) : 0);
  const seconds = guesses - Math.log10(2) - Math.log10(GUESSES_PER_SECOND);
  const reusedOn = used.find((u) => u.password === pw)?.site;
  const problems: string[] = [];
  if (pw.length < 8) problems.push(`Too short: ${pw.length} character${pw.length === 1 ? '' : 's'}. Use at least 12.`);
  else if (pw.length < 12) problems.push(`Short: ${pw.length} characters. Use at least 12.`);
  const missing = (Object.keys(kinds) as CharKind[]).filter((k) => !kinds[k]);
  if (pw && missing.length) problems.push(`No ${missing.map((k) => kindLabel[k]).join(', ')}.`);
  const said = new Set<string>();
  for (const p of pieces) {
    const line = p.kind === 'personal' ? `"${p.text}" is about you: anyone who knows you, or reads your profile, tries it first.`
      : p.kind === 'word' ? `"${p.text}" is a common word${/[0-9@$!]/.test(p.text) ? ', even with letters swapped for look-alikes' : ''}: it is near the top of every attacker's list.`
        : p.kind === 'year' ? `"${p.text}" is a year: there are only about 150 to try.`
          : p.kind === 'run' ? `"${p.text}" is a run along the keyboard or the alphabet.`
            : p.kind === 'repeat' ? `"${p.text}" repeats one character.` : '';
    if (line && !said.has(line)) { said.add(line); problems.push(line); }
  }
  if (reusedOn) problems.push(`Already used for ${reusedOn}: when one site leaks it, both accounts are open.`);
  const verdict: Verdict = reusedOn ? 'Very weak' : seconds < 0 ? 'Very weak' : seconds < 4 ? 'Weak' : seconds < 8 ? 'Fair' : 'Strong';
  return { length: pw.length, kinds, pool, pieces, randomGuesses, guesses, seconds, reusedOn, problems, verdict };
}

// A time, given as a power of ten of seconds, in words.
export function timeSaid(log10s: number): string {
  if (log10s < 0) return 'less than a second';
  const s = 10 ** log10s;
  const units: [number, string][] = [[31_557_600, 'year'], [86_400, 'day'], [3_600, 'hour'], [60, 'minute'], [1, 'second']];
  for (const [size, name] of units) {
    if (s < size) continue;
    const n = s / size;
    if (name === 'year' && n >= 1e6) {
      const big: [number, string][] = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']];
      if (n >= 1e15) return 'more than a thousand trillion years';
      const [b, word] = big.find(([x]) => n >= x) as [number, string];
      return `about ${Math.round(n / b)} ${word} years`;
    }
    // Two significant figures: the estimate is no better than that.
    const r = n >= 100 ? Number(n.toPrecision(2)) : Math.round(n);
    return `about ${r.toLocaleString('en-GB')} ${name}${r === 1 ? '' : 's'}`;
  }
  return 'less than a second';
}

// A power of ten written as a reader can take it in: 2.1 × 10¹¹.
export function powerSaid(log10n: number): string {
  if (log10n < 6) return Math.round(10 ** log10n).toLocaleString('en-GB');
  const e = Math.floor(log10n);
  const m = 10 ** (log10n - e);
  const sup = String(e).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');
  return `${m.toFixed(1)} × 10${sup}`;
}

// A site's password rules.
export interface Policy {
  name: string;
  min: number;
  // How many of the four kinds of character are needed.
  kinds: number;
  noPersonal?: boolean;
  noRuns?: boolean;
  notReused?: boolean;
  strong?: boolean;
}

export function policyConds(p: Policy): Cond<PwState>[] {
  const j = (s: PwState) => judge(s.typed, s.who, s.used);
  const out: Cond<PwState>[] = [
    { says: `At least ${p.min} characters`, met: (s) => s.typed.length >= p.min },
    {
      says: p.kinds >= 4 ? 'Capitals, small letters, digits and symbols' : `At least ${p.kinds} of: capitals, small letters, digits, symbols`,
      met: (s) => Object.values(kindsIn(s.typed)).filter(Boolean).length >= p.kinds,
    },
  ];
  if (p.noPersonal) out.push({ says: 'Nothing about the person: names, birth year, pets, places', met: (s) => s.typed.length > 0 && !j(s).pieces.some((x) => x.kind === 'personal') && !factWords(s.who).some((w) => s.typed.toLowerCase().includes(w)) });
  if (p.noRuns) out.push({ says: 'No keyboard or alphabet runs, no character three times over', met: (s) => s.typed.length > 0 && !j(s).pieces.some((x) => x.kind === 'run' || x.kind === 'repeat') });
  if (p.notReused) out.push({ says: 'Not a password used before', met: (s) => s.typed.length > 0 && !s.used.some((u) => u.password === s.typed) });
  if (p.strong) out.push({ says: 'Rated Strong: years to crack, worked out honestly', met: (s) => j(s).verdict === 'Strong' });
  return out;
}

export interface TwoFactor { method: 'none' | 'sms' | 'app'; code: string; entered: string; on: boolean; said: string }

// What a password task works on: whose account, what they used before,
// what is typed; or a list to judge; or the two-factor settings.
export interface PwState {
  mode: 'make' | 'spot' | 'tfa';
  who: Facts;
  used: readonly Used[];
  typed: string;
  list: readonly string[];
  marks: Readonly<Record<string, 'weak' | 'strong'>>;
  tfa: TwoFactor;
}

// Weak is anything an attacker gets in less than years, or that is built on
// the person, or used before.
export function isWeak(pw: string, who: Facts, used: readonly Used[]): boolean {
  const j = judge(pw, who, used);
  return j.verdict !== 'Strong' || j.pieces.some((p) => p.kind === 'personal') || Boolean(j.reusedOn);
}

export function turnOn(t: TwoFactor): TwoFactor {
  if (t.method === 'none') return { ...t, said: 'Choose how the codes come first: a text message or an authenticator app.' };
  if (t.entered !== t.code) return { ...t, said: 'That code is not the one on the phone. Type the six digits shown.' };
  return { ...t, on: true, said: 'Two-factor authentication is on. A stolen password alone no longer opens this account.' };
}

export const people: Record<string, Facts> = {
  ada: { name: 'Ada', surname: 'Obi', born: 2009, extras: ['Bingo', 'Unity'], about: 'Ada Obi, born 2009, at Unity College; her dog is Bingo.' },
  chidi: { name: 'Chidi', surname: 'Eze', born: 2008, extras: ['Enugu', 'Rex'], about: 'Chidi Eze, born 2008 in Enugu; his dog is Rex.' },
  halima: { name: 'Halima', surname: 'Bello', born: 2010, extras: ['Kano', 'Zainab'], about: 'Halima Bello, born 2010 in Kano; her sister is Zainab.' },
  femi: { name: 'Femi', surname: 'Adeyemi', born: 2007, extras: ['Ibadan', 'Lion'], about: 'Femi Adeyemi, born 2007, lives in Ibadan; his cat is Lion.' },
  ngozi: { name: 'Ngozi', surname: 'Okeke', born: 2009, extras: ['Onitsha', 'Chelsea'], about: 'Ngozi Okeke, born 2009 in Onitsha; she supports Chelsea.' },
};

const noTfa: TwoFactor = { method: 'none', code: '482913', entered: '', on: false, said: '' };
const stateOf = (who: Facts, change: Partial<PwState> = {}): PwState => ({ mode: 'make', who, used: [], typed: '', list: [], marks: {}, tfa: noTfa, ...change });

// The rules the lab teaches for a strong password, and the policy the
// mastery check holds a password to without showing it.
export const strongPolicy: Policy = { name: 'A strong password', min: 12, kinds: 4, noPersonal: true, noRuns: true, notReused: true, strong: true };

const spotConds: Cond<PwState>[] = [
  { says: 'Every one marked', met: (s) => s.list.every((p) => s.marks[p]) },
  { says: 'Every weak one marked weak', met: (s) => s.list.every((p) => !isWeak(p, s.who, s.used) || s.marks[p] === 'weak') },
  { says: 'Every strong one marked strong', met: (s) => s.list.every((p) => isWeak(p, s.who, s.used) || s.marks[p] === 'strong') },
];

export const pwGuided: readonly LabTask<PwState>[] = [
  {
    id: 'p-long', title: 'Length and kinds', ask: 'Make a password for Ada of at least 12 characters, with capitals, small letters, digits and symbols.',
    start: () => stateOf(people.ada!), conditions: policyConds({ name: '', min: 12, kinds: 4 }),
    how: ['Every character added multiplies the guesses by the size of the pool: 95 when all four kinds are used.', 'Watch the search space grow as you type.'],
  },
  {
    id: 'p-about', title: 'Nothing about you', ask: 'This password is built from facts about Ada. Change it so that it holds nothing about her and is rated Strong.',
    start: () => stateOf(people.ada!, { typed: 'Bingo@Obi2009' }), conditions: policyConds({ name: '', min: 12, kinds: 4, noPersonal: true, strong: true }),
    how: ['Bingo, Obi and 2009 are each one of a handful of guesses for anyone who knows Ada: the length counts for nothing.', 'Use words that have nothing to do with her, joined by symbols and digits, or random characters.'],
  },
  {
    id: 'p-spot', title: 'Spot the weak ones', ask: 'These are passwords Chidi is thinking of. Mark each one weak or strong.', given: [people.chidi!.about],
    start: () => stateOf(people.chidi!, { mode: 'spot', list: ['Chidi2008', 'qwerty123', 'Rex@Enugu!', 'P@ssw0rd2024', 'k7#Vq2!mZp9w', 'Mango-Kite-Drum-48'] }), conditions: spotConds,
    how: ['Weak: about him, a common word even with swapped letters, a keyboard run, or short.', 'Strong: long, all kinds, nothing about him, nothing common.'],
  },
  {
    id: 'p-2fa', title: 'Two-factor', ask: 'Turn on two-factor authentication for Ada\'s school portal account.',
    start: () => stateOf(people.ada!, { mode: 'tfa' }), conditions: [{ says: 'Two-factor authentication on', met: (s) => s.tfa.on }],
    how: ['Choose an authenticator app (safer: a code by text can be stolen by moving the number to another SIM) or a text message.', 'Type the six-digit code the phone shows, then Turn on.'],
  },
];

export const pwPractice: readonly LabTask<PwState>[] = [
  {
    id: 'p-portal', title: 'The school portal', ask: 'Make Chidi a new password for the school portal that meets its rules.', given: [people.chidi!.about, 'His old portal password: Chidi@2008'],
    start: () => stateOf(people.chidi!, { used: [{ site: 'the school portal', password: 'Chidi@2008' }] }),
    conditions: policyConds({ name: 'School portal', min: 10, kinds: 3, noPersonal: true, notReused: true }),
    how: ['Ten characters, three kinds, nothing about Chidi, not his old one.'],
  },
  {
    id: 'p-bank', title: 'A bank', ask: 'Make Halima a password for her bank app that meets the bank\'s rules.', given: [people.halima!.about, 'She already uses Kano1234 for email.'],
    start: () => stateOf(people.halima!, { used: [{ site: 'her email', password: 'Kano1234' }] }),
    conditions: policyConds({ name: 'Bank', min: 14, kinds: 4, noPersonal: true, noRuns: true, notReused: true, strong: true }),
    how: ['Fourteen characters with all four kinds; nothing about her; no 1234 or qwerty; not her email password.'],
  },
  {
    id: 'p-spot2', title: 'Spot the weak ones', ask: 'Mark each of Halima\'s passwords weak or strong.', given: [people.halima!.about, 'She already uses Kano1234 for email.'],
    start: () => stateOf(people.halima!, { mode: 'spot', used: [{ site: 'her email', password: 'Kano1234' }], list: ['Kano1234', 'Zainab#2010', 'Iloveyou!!!', 'Tq9$e4Lw!8vR', 'asdfghjkl', 'Copper!Yam!Radio!73'] }),
    conditions: spotConds, how: ['A password used elsewhere is weak however it looks: one leak opens both.'],
  },
];

// The check deals one person; the password must meet the strong policy,
// which it does not show.
export const pwMastery: readonly LabTask<PwState>[] = (['femi', 'ngozi', 'chidi'] as const).map((id) => {
  const who = people[id]!;
  const old = id === 'femi' ? 'Femi2007!' : id === 'ngozi' ? 'Chelsea@Ngozi1' : 'Rex12345';
  return {
    id: `p-m-${id}`, title: 'A password', ask: `Make ${who.name} a new password for the school portal: one that no attacker could crack, whether they know ${who.name} or not.`,
    given: [who.about, `${who.name}'s old password: ${old}`],
    start: () => stateOf(who, { used: [{ site: 'the school portal', password: old }] }), conditions: policyConds(strongPolicy), how: [],
  };
});

// What the learn stage says.
export const pwRules: readonly string[] = [
  'At least 12 characters: every character added multiplies the work of guessing.',
  'Capitals, small letters, digits and symbols: the more kinds, the bigger the pool each character is drawn from.',
  'Nothing about you: no name, birth year, pet, school, town or team.',
  'No common word on its own, even with letters swapped for look-alikes (P@ssw0rd), and no runs such as 1234 or qwerty.',
  'A different password for every account, so that one leak does not open the rest.',
  'Never shared, not even with a friend, and never written where others can see it. Change one that has been seen.',
];

export const pwNotes: readonly { name: string; is: string }[] = [
  { name: 'The search space', is: 'Each character can be any one of a pool: 26 small letters, 26 capitals, 10 digits, 33 symbols; 95 with all four. A password of a given length has pool × pool × … possibilities, pool to the power of the length. Eight small letters: 26⁸ ≈ 2.1 × 10¹¹. Twelve characters from all 95: 95¹² ≈ 5.4 × 10²³.' },
  { name: 'The time to crack', is: 'An attacker with a stolen file of scrambled (hashed) passwords tries about ten billion guesses a second, and finds a password after trying half the possibilities on average. Eight small letters: about 10 seconds. Twelve characters from all four kinds: hundreds of thousands of years.' },
  { name: 'Why a long password can still be weak', is: 'Attackers try names, years, common words and keyboard runs first. "Bingo@Obi2009" is 13 characters, but to someone who knows Ada it is three guesses from a short list and a symbol: seconds, not centuries.' },
  { name: 'Two-factor authentication', is: 'A second proof besides the password: a code from your phone, or a tap on it. A stolen password alone then does not open the account. An authenticator app is safer than a text message, which can be stolen by moving the number to another SIM.' },
];
