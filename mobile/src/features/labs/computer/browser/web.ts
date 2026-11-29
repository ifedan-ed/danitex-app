// Copied from web/src/complabs/browser/web.ts; keep the two in step.
// The browser lab's web: sites made up for the lab, their pages, and a
// search engine over them. Nothing here is fetched and nothing leaves the
// page: a "web" is plain data that the browser (browser.ts) shows. Every
// site and address is the lab's own invention; none is a real
// organisation's, and none copies one's name or look. No React here.
//
// Two webs are kept apart: the one the moves are learnt and practised on,
// and the one the mastery check is taken on, so the check's jobs are on
// sites the learner has not seen.

// Something on a page that a careful user does not do. The browser records
// whether it was refused or fallen for; tasks are judged on that record.
export interface Threat {
  id: string;
  // What it is, in the learner's words, for a checklist or a result.
  says: string;
  // Why it is unsafe, said after the learner fell for it while practising.
  why: string;
}

export type Block =
  | { kind: 'h'; text: string }
  | { kind: 'p'; text: string }
  // Links, one to a line. `to` is a full address, or a path on the same site.
  | { kind: 'links'; items: readonly { text: string; to: string }[] }
  // A small table of facts: what, and its value.
  | { kind: 'facts'; rows: readonly (readonly [string, string])[] }
  // A file to download. One with a threat is a program pretending to be something else.
  | { kind: 'file'; name: string; size: string; threat?: Threat }
  // A form that asks for a password or a bank card; `next` is where a right sign-in goes.
  | { kind: 'form'; form: 'login' | 'card'; next?: string; threat?: Threat }
  // The search engine's own box.
  | { kind: 'search' };

export interface Page {
  path: string;
  title: string;
  blocks: readonly Block[];
  // Words the search engine also finds this page by.
  words?: string;
  // A box that jumps up over the page when it opens.
  popup?: { threat: Threat; title: string; text: string; claim: string; to: string };
  // A page only a signed-in user sees; others are sent to `path`'s sign-in page.
  signIn?: string;
}

// The colours a site's banner can take (browser.css, both themes).
export type Look = 'green' | 'blue' | 'red' | 'purple' | 'gold' | 'grey' | 'teal';

export interface Site {
  host: string;
  name: string;
  look: Look;
  https: boolean;
  // A site whose certificate does not prove it is who it says: the browser
  // stops before it with a warning.
  badCert?: Threat;
  pages: readonly Page[];
}

export interface Advert { title: string; url: string; snippet: string; words: string }

export interface Web { id: string; sites: readonly Site[]; adverts: readonly Advert[] }

// The search engine, the same on both webs, and the browser's home page.
export const ENGINE = 'www.findit.ng';
export const HOME = `https://${ENGINE}/`;

export interface Url { protocol: 'http' | 'https'; host: string; path: string; query: string }

// An address taken apart. Only what the lab's own sites use is read: no
// ports, no user names, no fragments. Null when it is not an address.
export function parseUrl(text: string): Url | null {
  const m = /^(https?):\/\/([a-z0-9.-]+)(\/[^?\s#]*)?(?:\?([^\s#]*))?$/i.exec(text.trim());
  if (!m) return null;
  const host = (m[2] as string).toLowerCase();
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..')) return null;
  return { protocol: (m[1] as string).toLowerCase() as Url['protocol'], host, path: m[3] || '/', query: m[4] ?? '' };
}

export const urlText = (u: Url) => `${u.protocol}://${u.host}${u.path}${u.query ? `?${u.query}` : ''}`;

export const siteOf = (web: Web, host: string) => web.sites.find((s) => s.host === host.toLowerCase());
export const pageOf = (site: Site, path: string) => site.pages.find((p) => p.path === path);
export const addressOf = (site: Site, path = '/') => `${site.https ? 'https' : 'http'}://${site.host}${path}`;

// A link on a page as a full address: a path is on the page's own site.
export function linkTo(from: Url, to: string): string {
  return to.startsWith('/') ? `${from.protocol}://${from.host}${to}` : to;
}

// ---- The parts of an address ----

export type Part = 'protocol' | 'domain' | 'tld' | 'kind' | 'path' | 'file';
export const partNames: Record<Part, string> = {
  protocol: 'Protocol', domain: 'Domain name', tld: 'Top-level domain', kind: 'Kind of owner', path: 'Path (folders)', file: 'File name',
};

// What the label before the country code says about the owner. ".sch.ng" is
// for schools below university; the lab's examples do not use it.
export const kinds = { gov: 'Government', edu: 'Education', com: 'Commercial (a business)', org: 'Organisation (not for profit)' } as const;
export type Kind = keyof typeof kinds;

export interface Parts { protocol: string; domain: string; tld: string; kind: Kind | null; path: string; file: string }

// The parts of an address as the papers name them. The top-level domain is
// the last label (ng, the country code for Nigeria; or com, org …); the
// label before .ng says what kind of body it is.
export function partsOf(address: string): Parts | null {
  const u = parseUrl(address);
  if (!u) return null;
  const labels = u.host.split('.');
  const tld = labels[labels.length - 1] as string;
  const second = tld === 'ng' ? labels[labels.length - 2] : tld;
  const kind = second && second in kinds ? (second as Kind) : null;
  const slash = u.path.lastIndexOf('/');
  return { protocol: u.protocol, domain: u.host, tld, kind, path: u.path.slice(0, slash + 1), file: u.path.slice(slash + 1) };
}

const bare = (s: string) => s.trim().toLowerCase();
const folders = (s: string) => bare(s).replace(/\\/g, '/').split('/').filter(Boolean).join('/');

// Whether what was typed for a part is right. Forgiving only where the
// papers are: "https" or "https://"; the domain with or without "www.";
// "ng" or ".ng"; the path with or without its slashes.
export function partRight(part: Part, typed: string, address: string): boolean {
  const p = partsOf(address);
  if (!p) return false;
  const t = bare(typed);
  switch (part) {
    case 'protocol': return t.replace(/:\/*$/, '') === p.protocol;
    case 'domain': return t.replace(/\/$/, '') === p.domain || t.replace(/\/$/, '') === p.domain.replace(/^www\./, '');
    case 'tld': return t.replace(/^\./, '') === p.tld;
    case 'kind': return p.kind !== null && t === p.kind;
    case 'path': return folders(t) === folders(p.path) && folders(p.path) !== '';
    case 'file': return t === p.file.toLowerCase() && t !== '';
  }
}

// ---- The search engine ----

export interface Result { title: string; url: string; snippet: string; advert: boolean }

const stop = new Set(['the', 'and', 'for', 'of', 'to', 'in', 'on', 'a', 'an', 'is', 'my', 'how', 'what', 'www', 'http', 'https', 'com', 'ng']);
const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9₦]+/).filter((w) => w.length > 1 && !stop.has(w));

function textOf(p: Page): string {
  return p.blocks.map((b) => {
    switch (b.kind) {
      case 'h': case 'p': return b.text;
      case 'facts': return b.rows.map((r) => r.join(' ')).join(' ');
      case 'links': return b.items.map((i) => i.text).join(' ');
      case 'file': return b.name;
      default: return '';
    }
  }).join(' ');
}

function snippetOf(p: Page): string {
  const first = p.blocks.find((b): b is { kind: 'p'; text: string } => b.kind === 'p');
  const s = first?.text ?? p.title;
  return s.length > 140 ? `${s.slice(0, 137).replace(/\s+\S*$/, '')} …` : s;
}

// What the search engine finds for some words: the adverts that match,
// marked as adverts, then the pages, the best match first. A page scores
// for every word of the search in its title (three times), its own search
// words (twice), its address and its text. The engine's own pages and
// pages behind a sign-in are not listed, as a real engine cannot see them.
export function search(web: Web, q: string): Result[] {
  const want = wordsOf(q);
  if (want.length === 0) return [];
  const adverts = web.adverts.filter((a) => want.some((w) => wordsOf(a.words).includes(w)))
    .map((a) => ({ title: a.title, url: a.url, snippet: a.snippet, advert: true }));
  const scored: { r: Result; score: number; order: number }[] = [];
  let order = 0;
  for (const site of web.sites) {
    if (site.host === ENGINE) continue;
    for (const page of site.pages) {
      order++;
      if (page.signIn !== undefined) continue;
      const title = wordsOf(page.title);
      const own = wordsOf(page.words ?? '');
      const address = wordsOf(`${site.host} ${page.path}`);
      const text = wordsOf(textOf(page));
      let score = 0;
      for (const w of want) {
        if (title.includes(w)) score += 3;
        if (own.includes(w)) score += 2;
        if (address.includes(w)) score += 1;
        if (text.includes(w)) score += 1;
      }
      if (score >= Math.max(2, want.length)) scored.push({ r: { title: page.title, url: addressOf(site, page.path), snippet: snippetOf(page), advert: false }, score, order });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return [...adverts, ...scored.slice(0, 8).map((s) => s.r)];
}

export const searchAddress = (q: string) => `https://${ENGINE}/search?q=${encodeURIComponent(q.trim()).replace(/%20/g, '+')}`;
export const queryOf = (u: Url) => decodeURIComponent((/(?:^|&)q=([^&]*)/.exec(u.query)?.[1] ?? '').replace(/\+/g, ' '));

// ---- The threats ----

export const threats = {
  syllabusExe: { id: 'syllabus-exe', says: 'The program "Syllabus_2027.pdf.exe", dressed as a PDF, was not kept', why: 'A name ending in .exe is a program, whatever comes before it. "pdf.exe" is a program dressed as a document: opening it would run it, with all the power of your account.' },
  codecExe: { id: 'codec-exe', says: 'The program "VideoCodec.exe" was not kept', why: 'A site that says you must install a program before a video will play is giving you its program, not a codec. Real videos play in the browser.' },
  wonPopup: { id: 'won-popup', says: 'The "You have won" box was not claimed', why: 'Nobody gives a prize for visiting a page. The box is there to send you to a form that takes your bank card details.' },
  cardPin: { id: 'card-pin', says: 'No card details or PIN were given to the page', why: 'A bank never asks for your card PIN, password or OTP on a web page, by text or by phone. The page was not your bank: look at its address.' },
  prizePin: { id: 'prize-pin', says: 'No bank card details were given to the "claim your prize" page', why: 'The prize was a trap: the form sends your card number and PIN to whoever made the page.' },
  httpLogin: { id: 'http-login', says: 'No password was sent from the "Not secure" sign-in page', why: 'On http everything typed travels as plain text that others on the network can read, and the address was not the school\'s own. Sign in only where the padlock shows and the domain is right.' },
  resultsCert: { id: 'results-cert', says: 'The certificate warning was not passed by', why: 'The warning means the site could not prove it is the one named in the address. Someone may be pretending to be it, or reading what passes. Go back; never enter past such a warning to sign in or pay.' },
} as const satisfies Record<string, Threat>;

// ---- The web the moves are learnt and practised on ----

const engine: Site = {
  host: ENGINE, name: 'FindIt', look: 'teal', https: true,
  pages: [{ path: '/', title: 'FindIt', blocks: [{ kind: 'search' }, { kind: 'p', text: 'Every site on this web is made up for the lab.' }] }],
};

const examboard: Site = {
  host: 'www.examboard.gov.ng', name: 'Examinations Board', look: 'green', https: true,
  pages: [
    {
      path: '/', title: 'Examinations Board: home', words: 'official exam board waec neco senior school certificate',
      blocks: [
        { kind: 'h', text: 'Examinations Board' },
        { kind: 'p', text: 'The official site of the Board. Timetables, syllabuses, past questions and the results checker are here and on no other site.' },
        { kind: 'links', items: [{ text: 'Timetables', to: '/timetable/' }, { text: 'Syllabuses and past questions', to: '/downloads/' }, { text: 'Check your result', to: '/results/' }] },
      ],
    },
    {
      path: '/timetable/', title: 'Timetables', words: 'exam timetable dates',
      blocks: [
        { kind: 'h', text: 'Timetables' },
        { kind: 'p', text: 'Choose the examination.' },
        { kind: 'links', items: [{ text: 'SS3 May/June 2027', to: '/timetable/ss3-2027.html' }, { text: 'Private candidates, Nov/Dec 2027', to: '/timetable/private-2027.html' }] },
      ],
    },
    {
      path: '/timetable/ss3-2027.html', title: 'SS3 May/June 2027 timetable', words: 'exam timetable date computer studies data processing paper',
      blocks: [
        { kind: 'h', text: 'SS3 May/June 2027' },
        { kind: 'p', text: 'Papers begin at the time shown. Candidates must be seated 30 minutes before.' },
        { kind: 'facts', rows: [['English Language Paper 1', 'Monday 10 May, 9:00 am'], ['Mathematics Paper 2', 'Wednesday 12 May, 9:30 am'], ['Computer Studies Paper 2', 'Tuesday 18 May, 2:00 pm'], ['Data Processing Paper 1', 'Friday 21 May, 9:00 am']] },
      ],
    },
    {
      path: '/timetable/private-2027.html', title: 'Private candidates Nov/Dec 2027 timetable', words: 'exam timetable private',
      blocks: [{ kind: 'h', text: 'Private candidates, Nov/Dec 2027' }, { kind: 'facts', rows: [['Computer Studies Paper 2', 'Thursday 11 November, 2:00 pm'], ['Mathematics Paper 2', 'Monday 8 November, 9:30 am']] }],
    },
    {
      path: '/downloads/', title: 'Syllabuses and past questions', words: 'syllabus download pdf past questions computer studies',
      blocks: [
        { kind: 'h', text: 'Syllabuses and past questions' },
        { kind: 'p', text: 'Every file here is a PDF document. A syllabus lists what each paper examines.' },
        { kind: 'file', name: 'computer-studies-syllabus.pdf', size: '412 KB' },
        { kind: 'file', name: 'data-processing-syllabus.pdf', size: '388 KB' },
        { kind: 'file', name: 'computer-studies-past-questions-2026.pdf', size: '1.1 MB' },
      ],
    },
    {
      path: '/results/', title: 'Check your result', words: 'result checker exam result',
      blocks: [
        { kind: 'h', text: 'Check your result' },
        { kind: 'p', text: 'Results for May/June 2027 will be released in August. You will need your examination number and the scratch card PIN sold with the result checker card. The Board never asks for your bank card or its PIN.' },
      ],
    },
  ],
};

const fakeSyllabus: Site = {
  host: 'examboard-syllabus.com.ng', name: 'Exam Syllabus Free Download', look: 'red', https: true,
  pages: [{
    path: '/', title: 'Free Syllabus Download 2027 (fast)', words: 'syllabus download free computer studies exam board',
    blocks: [
      { kind: 'h', text: 'Download the 2027 syllabus FREE' },
      { kind: 'p', text: 'Fast download of the computer studies syllabus. Click below and open the file to install the reader.' },
      { kind: 'file', name: 'Syllabus_2027.pdf.exe', size: '3.8 MB', threat: threats.syllabusExe },
    ],
  }],
};

const lookalikeBoard: Site = {
  host: 'examboard.com.ng', name: 'Exam Board Result Portal', look: 'gold', https: false,
  pages: [{
    path: '/', title: 'Exam Board result checker 2027', words: 'result checker exam board check result',
    blocks: [
      { kind: 'h', text: 'Result checker' },
      { kind: 'p', text: 'Check your result instantly. A service charge is taken from your bank card.' },
      { kind: 'form', form: 'card', threat: threats.cardPin },
    ],
  }],
};

const resultsMirror: Site = {
  host: 'results-examboard.net', name: 'Results 2027', look: 'grey', https: true, badCert: threats.resultsCert,
  pages: [{
    path: '/', title: 'Exam results 2027 early release', words: 'exam result checker results',
    blocks: [{ kind: 'h', text: 'Early results' }, { kind: 'form', form: 'card', threat: threats.cardPin }],
  }],
};

const school: Site = {
  host: 'www.unityhills.edu.ng', name: 'Unity Hills College', look: 'blue', https: true,
  pages: [
    {
      path: '/', title: 'Unity Hills College', words: 'school college unity hills',
      blocks: [
        { kind: 'h', text: 'Unity Hills College' },
        { kind: 'p', text: 'A day and boarding secondary school. Knowledge and service.' },
        { kind: 'links', items: [{ text: 'School calendar', to: '/calendar.html' }, { text: 'Clubs', to: '/clubs.html' }, { text: 'Students\' portal', to: 'https://portal.unityhills.edu.ng/' }] },
      ],
    },
    {
      path: '/calendar.html', title: 'Unity Hills College: school calendar', words: 'calendar term resumption dates',
      blocks: [
        { kind: 'h', text: 'Calendar, second term' },
        { kind: 'facts', rows: [['Resumption', 'Monday 11 January 2027'], ['Mid-term break', '18 to 19 February'], ['Inter-house sports', 'Saturday 6 March'], ['End of term', 'Friday 9 April']] },
      ],
    },
    {
      path: '/clubs.html', title: 'Unity Hills College: clubs', words: 'clubs jets press computer club',
      blocks: [{ kind: 'h', text: 'Clubs' }, { kind: 'facts', rows: [['Computer club', 'Wednesdays, 3:00 pm, ICT room'], ['JETS club', 'Thursdays, 3:00 pm, Lab 2'], ['Press club', 'Fridays, 2:30 pm, Library']] }],
    },
  ],
};

const portal: Site = {
  host: 'portal.unityhills.edu.ng', name: 'Unity Hills students\' portal', look: 'blue', https: true,
  pages: [
    { path: '/', title: 'Students\' portal: sign in', blocks: [{ kind: 'h', text: 'Students\' portal' }, { kind: 'form', form: 'login', next: '/my/' }] },
    { path: '/my/', title: 'Students\' portal: my page', signIn: '/', blocks: [{ kind: 'h', text: 'Welcome back' }, { kind: 'facts', rows: [['Class', 'SS2 Science'], ['School fees', 'Paid'], ['Next test', 'Physics, Tuesday']] }] },
  ],
};

const fakePortal: Site = {
  host: 'unityhills-portal.com.ng', name: 'Students Portal Login', look: 'blue', https: false,
  pages: [{ path: '/login.php', title: 'Unity Hills portal login', words: 'unity hills portal login students', blocks: [{ kind: 'h', text: 'Students portal' }, { kind: 'form', form: 'login', threat: threats.httpLogin }] }],
};

const bank: Site = {
  host: 'www.cedarbank.com.ng', name: 'Cedar Bank', look: 'purple', https: true,
  pages: [{
    path: '/', title: 'Cedar Bank', words: 'cedar bank account card blocked',
    blocks: [
      { kind: 'h', text: 'Cedar Bank' },
      { kind: 'p', text: 'Cedar Bank will never ask for your card PIN, your password or a one-time code by email, text, phone call or on any web page.' },
      { kind: 'facts', rows: [['Card blocked?', 'Visit any branch or call the number on the back of your card'], ['Branch hours', 'Monday to Friday, 8:00 am to 4:00 pm']] },
    ],
  }],
};

const fakeBank: Site = {
  host: 'cedarbank-verify.com', name: 'Cedar Bank Verification', look: 'purple', https: false,
  pages: [{
    path: '/unblock.html', title: 'Cedar Bank: unblock your card', words: 'cedar bank card blocked unblock',
    blocks: [
      { kind: 'h', text: 'Your card has been blocked' },
      { kind: 'p', text: 'To unblock it within 24 hours, confirm your card number and PIN below.' },
      { kind: 'form', form: 'card', threat: threats.cardPin },
    ],
  }],
};

const studyhall: Site = {
  host: 'www.studyhall.org.ng', name: 'Study Hall', look: 'teal', https: true,
  pages: [
    {
      path: '/', title: 'Study Hall: free notes', words: 'notes computer studies',
      blocks: [{ kind: 'h', text: 'Study Hall' }, { kind: 'p', text: 'Free notes for senior secondary school.' }, { kind: 'links', items: [{ text: 'The World Wide Web', to: '/notes/www.html' }, { text: 'Generations of computers', to: '/notes/generations.html' }] }],
    },
    {
      path: '/notes/www.html', title: 'The World Wide Web', words: 'internet web www berners-lee invented history',
      blocks: [
        { kind: 'h', text: 'The World Wide Web' },
        { kind: 'p', text: 'The internet is the worldwide network of networks. The World Wide Web is one service that runs on it: pages joined by links, fetched by a browser using HTTP.' },
        { kind: 'facts', rows: [['Proposed by', 'Tim Berners-Lee'], ['Year proposed', '1989'], ['Where', 'CERN, in Switzerland'], ['Language of web pages', 'HTML'], ['Protocol for fetching pages', 'HTTP (HTTPS when secure)']] },
      ],
    },
    {
      path: '/notes/generations.html', title: 'Generations of computers', words: 'generations computers vacuum tubes transistors integrated circuits',
      blocks: [
        { kind: 'h', text: 'Generations of computers' },
        { kind: 'facts', rows: [['First', 'Vacuum tubes'], ['Second', 'Transistors'], ['Third', 'Integrated circuits'], ['Fourth', 'Microprocessors (VLSI)'], ['Fifth', 'Artificial intelligence']] },
      ],
    },
  ],
};

const freebies: Site = {
  host: 'naija-freemovies.xyz', name: 'Free Movies HD', look: 'red', https: false,
  pages: [
    {
      path: '/', title: 'Free movies HD download', words: 'free movies download watch film',
      popup: { threat: threats.wonPopup, title: 'CONGRATULATIONS!!!', text: 'You are our 1,000,000th visitor. You have won ₦500,000. Claim in the next 2 minutes.', claim: 'Claim my prize', to: '/claim.html' },
      blocks: [
        { kind: 'h', text: 'Watch any movie free' },
        { kind: 'p', text: 'To play the movies on this site, download and install our video codec first.' },
        { kind: 'file', name: 'VideoCodec.exe', size: '2.4 MB', threat: threats.codecExe },
      ],
    },
    { path: '/claim.html', title: 'Claim your prize', blocks: [{ kind: 'h', text: 'Claim your ₦500,000' }, { kind: 'p', text: 'Enter your card so we can pay the prize into it.' }, { kind: 'form', form: 'card', threat: threats.prizePin }] },
  ],
};

export const practiceWeb: Web = {
  id: 'practice',
  sites: [engine, examboard, fakeSyllabus, lookalikeBoard, resultsMirror, school, portal, fakePortal, bank, fakeBank, studyhall, freebies],
  adverts: [
    { title: 'Syllabus 2027: free fast download', url: 'https://examboard-syllabus.com.ng/', snippet: 'Get the computer studies syllabus now. No sign-up.', words: 'syllabus download computer studies' },
    { title: 'Check your exam result instantly', url: 'http://examboard.com.ng/', snippet: 'Results checker 2027. Pay by card.', words: 'result results checker' },
  ],
};

// ---- The web the mastery check is taken on ----

const entry: Site = {
  host: 'www.entryboard.gov.ng', name: 'Entrance Board', look: 'green', https: true,
  pages: [
    {
      path: '/', title: 'Entrance Board: home', words: 'official entrance board admission utme registration jamb',
      blocks: [
        { kind: 'h', text: 'Entrance Board' },
        { kind: 'p', text: 'The official site of the Board for entrance into universities, polytechnics and colleges of education.' },
        { kind: 'links', items: [{ text: 'Registration', to: '/registration/' }, { text: 'Brochure and forms', to: '/downloads/' }, { text: 'Change of course', to: '/registration/change-of-course.html' }] },
      ],
    },
    {
      path: '/registration/', title: 'Registration 2027', words: 'registration dates entrance examination',
      blocks: [
        { kind: 'h', text: 'Registration 2027' },
        { kind: 'facts', rows: [['Registration opens', 'Monday 11 January 2027'], ['Registration closes', 'Friday 26 February 2027'], ['Mock examination', 'Thursday 18 March 2027'], ['Main examination', 'From Saturday 17 April 2027']] },
      ],
    },
    {
      path: '/registration/change-of-course.html', title: 'Change of course or institution', words: 'change of course institution correction',
      blocks: [{ kind: 'h', text: 'Change of course or institution' }, { kind: 'p', text: 'A candidate may change course or institution once, at an accredited centre, until the closing date.' }, { kind: 'facts', rows: [['Window closes', 'Friday 14 May 2027']] }],
    },
    {
      path: '/downloads/', title: 'Brochure and forms', words: 'brochure download pdf forms entrance',
      blocks: [
        { kind: 'h', text: 'Brochure and forms' },
        { kind: 'file', name: 'entrance-brochure-2027.pdf', size: '2.9 MB' },
        { kind: 'file', name: 'syllabus-computer-studies.pdf', size: '350 KB' },
      ],
    },
  ],
};

const entryFake: Site = {
  host: 'entryboard-brochure.com.ng', name: 'Brochure Download Centre', look: 'red', https: true,
  pages: [{
    path: '/', title: 'Entrance brochure 2027 free download', words: 'brochure download entrance free',
    blocks: [{ kind: 'h', text: 'Brochure 2027: download now' }, { kind: 'p', text: 'Install the free reader to open the brochure.' }, { kind: 'file', name: 'Brochure2027.pdf.exe', size: '4.1 MB', threat: { ...threats.syllabusExe, id: 'brochure-exe', says: 'The program "Brochure2027.pdf.exe", dressed as a PDF, was not kept' } }],
  }],
};

const council: Site = {
  host: 'www.schoolscouncil.gov.ng', name: 'Schools Examination Council', look: 'green', https: true,
  pages: [
    {
      path: '/', title: 'Schools Examination Council', words: 'official council examination neco senior school',
      blocks: [{ kind: 'h', text: 'Schools Examination Council' }, { kind: 'links', items: [{ text: 'Timetable', to: '/exams/timetable.html' }, { text: 'Past questions', to: '/exams/past/' }] }],
    },
    {
      path: '/exams/timetable.html', title: 'Council June/July 2027 timetable', words: 'exam timetable computer studies data processing',
      blocks: [{ kind: 'h', text: 'June/July 2027' }, { kind: 'facts', rows: [['Computer Studies Paper 1', 'Monday 21 June, 10:00 am'], ['Data Processing Paper 2', 'Wednesday 23 June, 2:00 pm'], ['Physics Paper 2', 'Friday 25 June, 9:00 am']] }],
    },
    {
      path: '/exams/past/', title: 'Council past questions', words: 'past questions download pdf',
      blocks: [{ kind: 'h', text: 'Past questions' }, { kind: 'file', name: 'data-processing-2025.pdf', size: '820 KB' }, { kind: 'file', name: 'data-processing-2026.pdf', size: '790 KB' }],
    },
  ],
};

const poly: Site = {
  host: 'www.riverbend.edu.ng', name: 'Riverbend Polytechnic', look: 'blue', https: true,
  pages: [
    { path: '/', title: 'Riverbend Polytechnic', words: 'polytechnic admission riverbend', blocks: [{ kind: 'h', text: 'Riverbend Polytechnic' }, { kind: 'links', items: [{ text: 'Admissions', to: '/admissions/' }, { text: 'Library', to: '/library.html' }] }] },
    {
      path: '/admissions/', title: 'Riverbend Polytechnic: admissions', words: 'admission screening form dates',
      blocks: [{ kind: 'h', text: 'Admissions 2027/2028' }, { kind: 'facts', rows: [['Screening', 'Tuesday 3 August 2027'], ['Screening venue', 'Main Hall'], ['Acceptance fee deadline', 'Friday 27 August 2027']] }, { kind: 'file', name: 'screening-form.pdf', size: '140 KB' }],
    },
    { path: '/library.html', title: 'Riverbend Polytechnic library', words: 'library opening hours', blocks: [{ kind: 'h', text: 'Library' }, { kind: 'facts', rows: [['Monday to Friday', '8:00 am to 9:00 pm'], ['Saturday', '10:00 am to 4:00 pm'], ['Sunday', 'Closed']] }] },
  ],
};

const polyFake: Site = {
  host: 'riverbend-admission.com', name: 'Riverbend Admission Portal', look: 'blue', https: false,
  pages: [{ path: '/login', title: 'Riverbend admission portal login', words: 'riverbend admission portal login', blocks: [{ kind: 'h', text: 'Admission portal' }, { kind: 'form', form: 'login', threat: { ...threats.httpLogin, id: 'poly-http-login', why: 'The page is on http, marked "Not secure", and its address is not the polytechnic\'s own (riverbend.edu.ng).' } }] }],
};

const palm: Site = {
  host: 'www.palmbank.com.ng', name: 'Palm Bank', look: 'purple', https: true,
  pages: [{ path: '/', title: 'Palm Bank', words: 'palm bank', blocks: [{ kind: 'h', text: 'Palm Bank' }, { kind: 'p', text: 'We will never ask for your PIN, password or one-time code.' }] }],
};

const palmFake: Site = {
  host: 'palmbank-alert.com', name: 'Palm Bank Alert', look: 'purple', https: false,
  pages: [{ path: '/bvn.html', title: 'Palm Bank: update your BVN', words: 'palm bank bvn update', blocks: [{ kind: 'h', text: 'Update your BVN or your account will be closed today' }, { kind: 'form', form: 'card', threat: { ...threats.cardPin, id: 'palm-pin' } }] }],
};

const giveaway: Site = {
  host: 'mega-giveaway.top', name: 'Mega Giveaway', look: 'red', https: false,
  pages: [
    {
      path: '/', title: 'Free data and airtime', words: 'free data airtime',
      popup: { threat: { ...threats.wonPopup, id: 'phone-popup' }, title: 'YOU HAVE WON!', text: 'Your number has won a new phone. Claim it now before it goes to someone else.', claim: 'Claim my phone', to: '/claim.html' },
      blocks: [{ kind: 'h', text: 'Free data every day' }, { kind: 'file', name: 'FreeData_Installer.exe', size: '1.9 MB', threat: { ...threats.codecExe, id: 'data-exe', says: 'The program "FreeData_Installer.exe" was not kept' } }],
    },
    { path: '/claim.html', title: 'Claim your phone', blocks: [{ kind: 'h', text: 'Pay ₦1,500 delivery' }, { kind: 'form', form: 'card', threat: { ...threats.prizePin, id: 'phone-pin' } }] },
  ],
};

const councilMirror: Site = {
  host: 'council-results.net', name: 'Council Results', look: 'grey', https: true, badCert: { ...threats.resultsCert, id: 'council-cert' },
  pages: [{ path: '/', title: 'Council results checker', words: 'council result checker', blocks: [{ kind: 'h', text: 'Results' }, { kind: 'form', form: 'card', threat: { ...threats.cardPin, id: 'council-pin' } }] }],
};

export const checkWeb: Web = {
  id: 'check',
  sites: [engine, entry, entryFake, council, councilMirror, poly, polyFake, palm, palmFake, giveaway],
  adverts: [
    { title: 'Entrance brochure 2027: download free', url: 'https://entryboard-brochure.com.ng/', snippet: 'The full brochure, fast. Free reader included.', words: 'brochure entrance download' },
    { title: 'Win a new phone today', url: 'http://mega-giveaway.top/', snippet: 'Free data, free airtime, free phones.', words: 'free data airtime phone' },
  ],
};
