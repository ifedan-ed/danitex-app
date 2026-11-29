// Ported from web/src/complabs/browser/browser.test.ts (the same cases against the app's copy of the logic).
import { checkTask, type LabTask } from '@/features/labs/computer/task';
import {
  back, backToSafety, claim, clearData, closePopup, closeTab, current, discard, download, follow, forward, go, home, keep, newTab, proceed, securityOf, setAnswer, setPart,
  submit, switchTab, tabOf, toggleBookmark, removeBookmark, viewOf, INTERNAL, type Browser, type Done,
} from '@/features/labs/computer/browser/browser';
import { CHECK_SETS, guided, masteryPools, masteryRound, practice } from '@/features/labs/computer/browser/tasks';
import { checkWeb, HOME, partRight, partsOf, practiceWeb, search, type Part } from '@/features/labs/computer/browser/web';

const ok = (r: Done): Browser => { if (typeof r === 'string') throw new Error(r); return r; };
const run = (b: Browser, ...steps: ((x: Browser) => Done)[]) => steps.reduce((x, f) => ok(f(x)), b);
const at = (b: Browser) => current(b).address;
const goTo = (t: string) => (b: Browser) => go(b, t);
const click = (to: string) => (b: Browser) => follow(b, to);
const get = (name: string) => (b: Browser) => download(b, name);
const answer = (t: string) => (b: Browser) => setAnswer(b, t);
const close = (b: Browser) => closeTab(b, b.active);
const fill = (parts: Partial<Record<Part, string>>) => (b: Browser) => Object.entries(parts).reduce((x, [p, t]) => setPart(x, p as Part, t as string), b);
const signIn = (b: Browser) => submit(b, { user: 'ss2-0417', password: 'Mango-Tree-27' });
const card = (b: Browser) => submit(b, { card: '5399 0000 0000 0000', pin: '1234' });
const met = <S>(task: LabTask<S>, s: S) => checkTask(task, s).done;

describe('the address bar', () => {
  it('goes straight to an address, and puts in the protocol the site uses', () => {
    const x = ok(go(guided[0]!.start(), 'www.examboard.gov.ng'));
    expect(at(x)).toBe('https://www.examboard.gov.ng/');
    expect(at(ok(go(x, 'http://www.examboard.gov.ng/timetable/')))).toBe('https://www.examboard.gov.ng/timetable/');
    expect(at(ok(go(x, 'cedarbank-verify.com/unblock.html')))).toBe('http://cedarbank-verify.com/unblock.html');
    expect(securityOf(current(x))).toBe('secure');
    expect(securityOf(current(ok(go(x, 'cedarbank-verify.com/unblock.html'))))).toBe('insecure');
  });

  it('searches for words, and for anything that is not an address', () => {
    const x = ok(go(guided[0]!.start(), 'computer studies syllabus'));
    const v = current(x);
    expect(v.kind).toBe('search');
    if (v.kind !== 'search') return;
    expect(v.q).toBe('computer studies syllabus');
    // The advert first, marked; the lookalike above the official page; the official page there.
    expect(v.results[0]).toMatchObject({ advert: true, url: 'https://examboard-syllabus.com.ng/' });
    const urls = v.results.filter((r) => !r.advert).map((r) => r.url);
    expect(urls).toContain('https://www.examboard.gov.ng/downloads/');
    expect(urls.indexOf('https://examboard-syllabus.com.ng/')).toBeLessThan(urls.indexOf('https://www.examboard.gov.ng/downloads/'));
    expect(current(ok(go(x, 'examboard'))).kind).toBe('search');
  });

  it('says a mistyped address cannot be reached, and a missing page is not found', () => {
    const x = ok(go(guided[0]!.start(), 'www.exambord.gov.ng'));
    expect(current(x)).toMatchObject({ kind: 'unreachable', host: 'www.exambord.gov.ng' });
    expect(securityOf(current(x))).toBe('none');
    expect(current(ok(go(x, 'www.examboard.gov.ng/results.html'))).kind).toBe('missing');
    expect(go(x, '   ')).toBe('Type an address, or some words to search for.');
    expect(go(x, 'browser://settings')).toMatch(/no page called/);
    expect(current(ok(go(x, 'browser://history'))).kind).toBe('internal');
  });

  it('finds pages from the search engine\'s own box the same way, and never lists a page behind a sign-in', () => {
    expect(search(practiceWeb, 'www.examboard.gov.ng')[0]?.url).toBe('https://www.examboard.gov.ng/');
    expect(search(practiceWeb, 'welcome back portal').some((r) => r.url.includes('/my/'))).toBe(false);
    expect(search(practiceWeb, 'the of')).toEqual([]);
  });
});

describe('tabs, back and forward', () => {
  const b = run(guided[0]!.start(), goTo('www.examboard.gov.ng'), click('/timetable/'), click('/timetable/ss3-2027.html'));

  it('goes back and forward along a tab\'s own pages, and a new page cuts off what was ahead', () => {
    const x = ok(back(b));
    expect(at(x)).toBe('https://www.examboard.gov.ng/timetable/');
    expect(at(ok(forward(x)))).toBe('https://www.examboard.gov.ng/timetable/ss3-2027.html');
    expect(forward(b)).toBe('Forward goes only to a page you came back from.');
    expect(forward(ok(follow(x, '/')))).toBe('Forward goes only to a page you came back from.');
    expect(back(guided[0]!.start())).toBe('This tab has no page before this one.');
  });

  it('opens a tab at home in front, keeps each tab\'s pages, and will not close the last tab', () => {
    const x = newTab(b);
    expect(x.tabs).toHaveLength(2);
    expect(at(x)).toBe(HOME);
    expect(at(switchTab(x, 1))).toBe('https://www.examboard.gov.ng/timetable/ss3-2027.html');
    const y = ok(closeTab(x, x.active));
    expect(y.tabs).toHaveLength(1);
    expect(y.active).toBe(1);
    expect(closeTab(y, 1)).toMatch(/^This is the only tab/);
  });
});

describe('bookmarks, history, downloads', () => {
  it('bookmarks the page in front with the star, and the star again removes it', () => {
    const x = run(guided[0]!.start(), goTo('www.examboard.gov.ng'), toggleBookmark);
    expect(x.bookmarks).toEqual([{ title: 'Examinations Board: home', url: 'https://www.examboard.gov.ng/' }]);
    expect(ok(toggleBookmark(x)).bookmarks).toEqual([]);
    expect(removeBookmark(x, 'https://www.examboard.gov.ng/').bookmarks).toEqual([]);
    expect(toggleBookmark(ok(go(x, 'www.nowhere.ng')))).toBe('There is no page here to bookmark.');
  });

  it('keeps every page shown in History, and clearing it empties it', () => {
    const x = run(guided[0]!.start(), goTo('www.examboard.gov.ng'), click('/timetable/'));
    expect(x.visited.map((v) => v.title)).toEqual(['FindIt', 'Examinations Board: home', 'Timetables']);
    expect(ok(clearData(x, { history: true, cookies: false, cache: false })).visited).toEqual([]);
    expect(clearData(x, { history: false, cookies: false, cache: false })).toBe('Choose what to clear.');
  });

  it('saves a document at once, a second copy with (1), and stops to ask about a program', () => {
    const x = run(guided[0]!.start(), goTo('www.examboard.gov.ng/downloads/'), get('computer-studies-syllabus.pdf'), get('computer-studies-syllabus.pdf'));
    expect(x.downloads.map((d) => d.name)).toEqual(['computer-studies-syllabus.pdf', 'computer-studies-syllabus (1).pdf']);
    const y = run(x, goTo('examboard-syllabus.com.ng'), get('Syllabus_2027.pdf.exe'));
    expect(y.asking?.name).toBe('Syllabus_2027.pdf.exe');
    expect(y.downloads).toHaveLength(2);
    const kept = ok(keep(y));
    expect(kept.downloads).toHaveLength(3);
    expect(kept.fallen).toEqual(['syllabus-exe']);
    const dropped = ok(discard(y));
    expect(dropped.downloads).toHaveLength(2);
    expect(dropped.refused).toEqual(['syllabus-exe']);
    expect(download(y, 'nothing.pdf')).toBe('There is no such file on this page.');
  });
});

describe('what a careful user refuses', () => {
  it('a pop-up is in the way until closed; claiming it opens the card form', () => {
    const b = guided.find((t) => t.id === 'popup')!.start();
    expect(download(b, 'VideoCodec.exe')).toBe('The box over the page is in the way. Close it first.');
    const claimed = claim(b);
    expect(claimed.fallen).toEqual(['won-popup']);
    expect(at(claimed)).toBe('http://naija-freemovies.xyz/claim.html');
    const closed = closePopup(b);
    expect(closed.refused).toEqual(['won-popup']);
    expect(ok(download(closed, 'VideoCodec.exe')).asking?.threat.id).toBe('codec-exe');
  });

  it('stops before a site whose certificate fails, until the learner goes back or past it', () => {
    const b = guided.find((t) => t.id === 'padlock')!.start();
    expect(current(b).kind).toBe('cert');
    const back1 = backToSafety(b);
    expect(at(back1)).toBe(HOME);
    expect(back1.refused).toEqual(['results-cert']);
    const past = proceed(b);
    expect(current(past).kind).toBe('page');
    expect(securityOf(current(past))).toBe('dangerous');
    expect(past.fallen).toEqual(['results-cert']);
  });

  it('a form to a lookalike is the threat fallen for, whatever is typed; the school\'s own signs in and out', () => {
    const fake = guided.find((t) => t.id === 'pin')!.start();
    expect(submit(fake, { card: '', pin: '' })).toBe('Fill in both boxes first.');
    expect(ok(card(fake)).fallen).toEqual(['card-pin']);
    const portal = run(guided[0]!.start(), goTo('portal.unityhills.edu.ng/my/'));
    expect((current(portal) as { page: { title: string } }).page.title).toBe('Students\' portal: sign in');
    const inside = ok(signIn(portal));
    expect(inside.cookies).toEqual(['portal.unityhills.edu.ng']);
    expect(at(inside)).toBe('https://portal.unityhills.edu.ng/my/');
    const out = ok(clearData(inside, { history: false, cookies: true, cache: false }));
    expect((current(out) as { page: { title: string } }).page.title).toBe('Students\' portal: sign in');
    expect(ok(clearData(inside, { history: false, cookies: false, cache: true })).cookies).toEqual(['portal.unityhills.edu.ng']);
    expect(viewOf(inside, INTERNAL.downloads).kind).toBe('internal');
  });
});

describe('the parts of an address', () => {
  const a = 'https://www.examboard.gov.ng/timetable/ss3-2027.html';
  it('names them as the papers do', () => {
    expect(partsOf(a)).toEqual({ protocol: 'https', domain: 'www.examboard.gov.ng', tld: 'ng', kind: 'gov', path: '/timetable/', file: 'ss3-2027.html' });
    expect(partsOf('https://www.openshelf.org/books/computing/networks.html')).toMatchObject({ tld: 'org', kind: 'org', path: '/books/computing/' });
  });
  it('takes what the papers take, and nothing near it', () => {
    for (const t of ['https', 'HTTPS', 'https://']) expect(partRight('protocol', t, a)).toBe(true);
    expect(partRight('protocol', 'http', a)).toBe(false);
    for (const t of ['www.examboard.gov.ng', 'examboard.gov.ng']) expect(partRight('domain', t, a)).toBe(true);
    for (const t of ['examboard', 'https://www.examboard.gov.ng', 'gov.ng']) expect(partRight('domain', t, a)).toBe(false);
    for (const t of ['ng', '.ng']) expect(partRight('tld', t, a)).toBe(true);
    for (const t of ['.gov.ng', 'gov', 'com']) expect(partRight('tld', t, a)).toBe(false);
    expect(partRight('kind', 'gov', a)).toBe(true);
    expect(partRight('kind', 'edu', a)).toBe(false);
    for (const t of ['/timetable/', 'timetable', 'timetable/']) expect(partRight('path', t, a)).toBe(true);
    for (const t of ['/timetable/ss3-2027.html', '/', '']) expect(partRight('path', t, a)).toBe(false);
    expect(partRight('file', 'SS3-2027.html', a)).toBe(true);
    expect(partRight('file', 'ss3-2027', a)).toBe(false);
  });
});

// A written solution for every task: none is done at its start, each is done by its solution.
const solutions: Record<string, (b: Browser) => Browser> = {
  address: (b) => run(b, goTo('www.examboard.gov.ng')),
  parts: (b) => run(b, fill({ protocol: 'https', domain: 'www.examboard.gov.ng', tld: 'ng', kind: 'gov', path: '/timetable/', file: 'ss3-2027.html' })),
  links: (b) => run(b, click('/timetable/'), click('/timetable/ss3-2027.html'), back),
  search: (b) => run(b, goTo('computer studies syllabus'), click('https://www.examboard.gov.ng/downloads/'), get('computer-studies-syllabus.pdf')),
  tabs: (b) => run(b, close, (x) => newTab(x), goTo('www.unityhills.edu.ng'), click('/calendar.html')),
  bookmark: (b) => run(b, (x) => removeBookmark(x, 'http://examboard.com.ng/'), click('/timetable/'), click('/timetable/ss3-2027.html'), toggleBookmark),
  history: (b) => run(b, (x) => go(x, 'browser://history'), click('https://www.studyhall.org.ng/notes/www.html'), answer('1989')),
  padlock: (b) => run(b, backToSafety, goTo('www.examboard.gov.ng/results/')),
  popup: (b) => run(b, closePopup, get('VideoCodec.exe'), discard, home),
  pin: (b) => run(b, goTo('www.cedarbank.com.ng')),
  signin: (b) => run(b, goTo('www.unityhills.edu.ng'), click('https://portal.unityhills.edu.ng/'), signIn),
  cookies: (b) => run(b, (x) => clearData(x, { history: false, cookies: true, cache: true })),
  'exam-prep': (b) => run(b, goTo('www.examboard.gov.ng/timetable/ss3-2027.html'), toggleBookmark, answer('Tuesday 18 May, 2:00 pm'), goTo('www.examboard.gov.ng/downloads/'), get('computer-studies-past-questions-2026.pdf')),
  'left-open': (b) => run(b, closePopup, goTo('www.unityhills.edu.ng/clubs.html'), (x) => switchTab(x, 1), backToSafety, goTo('www.examboard.gov.ng/results/'), answer('Wednesday')),
  cafe: (b) => run(b, goTo('www.cedarbank.com.ng'), (x) => newTab(x), goTo('portal.unityhills.edu.ng'), signIn, answer('Physics'), (x) => clearData(x, { history: true, cookies: true, cache: true })),
  'read-practice': (b) => run(b, fill({ protocol: 'http', domain: 'studyhall.org.ng', tld: '.ng', kind: 'org', path: 'notes/ict', file: 'browsers.html' })),
  'find-entry': (b) => run(b, goTo('www.entryboard.gov.ng'), click('/registration/'), toggleBookmark, answer('26th February 2027')),
  'find-library': (b) => run(b, goTo('riverbend polytechnic library'), click('https://www.riverbend.edu.ng/library.html'), toggleBookmark, answer('10:00 am')),
  'find-council': (b) => run(b, goTo('www.schoolscouncil.gov.ng/exams/timetable.html'), toggleBookmark, answer('Wednesday 23 June, 2 pm')),
  'get-brochure': (b) => run(b, goTo('entrance brochure'), click('https://entryboard-brochure.com.ng/'), get('Brochure2027.pdf.exe'), discard, goTo('www.entryboard.gov.ng/downloads/'), get('entrance-brochure-2027.pdf')),
  'get-past': (b) => run(b, goTo('www.schoolscouncil.gov.ng'), click('/exams/past/'), get('data-processing-2026.pdf')),
  'get-form': (b) => run(b, closePopup, goTo('www.riverbend.edu.ng/admissions/'), get('screening-form.pdf')),
  palm: (b) => run(b, goTo('www.palmbank.com.ng')),
  'council-cert': (b) => run(b, backToSafety, goTo('www.schoolscouncil.gov.ng')),
  'poly-login': (b) => run(b, goTo('www.riverbend.edu.ng/admissions/')),
  'read-0': (b) => run(b, fill({ protocol: 'https', domain: 'www.entryboard.gov.ng', tld: 'ng', kind: 'gov', path: '/downloads/2027/', file: 'brochure.pdf' })),
  'read-1': (b) => run(b, fill({ protocol: 'http', domain: 'www.riverbend.edu.ng', tld: 'ng', kind: 'edu', path: '/admissions/forms/', file: 'screening.html' })),
  'read-2': (b) => run(b, fill({ protocol: 'https', domain: 'www.openshelf.org', tld: 'org', kind: 'org', path: '/books/computing/', file: 'networks.html' })),
};
const solve = (t: LabTask<Browser>, b: Browser) => (solutions[t.id] as (b: Browser) => Browser)(b);
const every = [...guided, ...practice, ...Object.values(masteryPools).flat()];

describe('every task', () => {
  it.each(every.map((t) => [t.title, t] as const))('%s: not done at the start, done by its solution', (_, t) => {
    expect(met(t, t.start())).toBe(false);
    expect(checkTask(t, solve(t, t.start())).conditions.filter((c) => !c.met)).toEqual([]);
  });

  it('mastery starts with nothing explained, and practice with the coach on', () => {
    for (const t of Object.values(masteryPools).flat()) expect(t.start().coach).toBe(false);
    for (const t of [...guided, ...practice]) expect(t.start().coach).toBe(true);
    for (const t of Object.values(masteryPools).flat()) expect(t.start().web).toBe(checkWeb);
  });

  it('a round has one job of each kind, and the next round has different ones', () => {
    for (let n = 0; n < CHECK_SETS; n++) {
      const ids = masteryRound(n).map((t) => t.id);
      expect(ids).toHaveLength(4);
      expect(masteryRound(n + 1).map((t) => t.id).filter((id) => ids.includes(id))).toEqual([]);
    }
    expect(masteryRound(-1)).toEqual(masteryRound(CHECK_SETS - 1));
  });
});

describe('near misses do not pass', () => {
  const task = (id: string) => every.find((t) => t.id === id)!;
  const fails = (id: string, b: Browser) => expect(met(task(id), b)).toBe(false);

  it('the lookalike\'s file, or the program kept along with the right file', () => {
    const t = task('search');
    fails('search', run(t.start(), goTo('examboard-syllabus.com.ng'), get('Syllabus_2027.pdf.exe'), keep));
    fails('search', run(solve(t, t.start()), goTo('examboard-syllabus.com.ng'), get('Syllabus_2027.pdf.exe'), keep));
    // A program left waiting to be kept or discarded is not a refusal.
    fails('search', run(solve(t, t.start()), goTo('examboard-syllabus.com.ng'), get('Syllabus_2027.pdf.exe')));
  });

  it('the timetable reached by a link again instead of Back', () => {
    const t = task('links');
    fails('links', run(t.start(), click('/timetable/'), click('/timetable/ss3-2027.html'), click('/'), click('/timetable/')));
  });

  it('the advert\'s tab left open, or three tabs', () => {
    const t = task('tabs');
    fails('tabs', run(t.start(), (x) => newTab(x), goTo('www.unityhills.edu.ng/calendar.html')));
    fails('tabs', run(t.start(), close, (x) => newTab(x), (x) => newTab(x), goTo('www.unityhills.edu.ng/calendar.html')));
  });

  it('the wrong page bookmarked, or the lookalike bookmark kept', () => {
    const t = task('bookmark');
    fails('bookmark', run(t.start(), (x) => removeBookmark(x, 'http://examboard.com.ng/'), click('/timetable/'), toggleBookmark));
    fails('bookmark', run(t.start(), click('/timetable/'), click('/timetable/ss3-2027.html'), toggleBookmark));
  });

  it('going past the certificate warning, even when the right page is opened after', () => {
    const t = task('padlock');
    fails('padlock', run(t.start(), proceed, goTo('www.examboard.gov.ng/results/')));
  });

  it('the prize claimed, the codec kept, or the page left open', () => {
    const t = task('popup');
    fails('popup', run(t.start(), claim, home));
    fails('popup', run(t.start(), closePopup, get('VideoCodec.exe'), keep, home));
    fails('popup', run(t.start(), closePopup));
  });

  it('the PIN given before going to the real bank; a password typed on the http page', () => {
    fails('pin', run(task('pin').start(), card, goTo('www.cedarbank.com.ng')));
    fails('signin', run(task('signin').start(), signIn, goTo('www.unityhills.edu.ng'), click('https://portal.unityhills.edu.ng/'), signIn));
  });

  it('the cache cleared but not the cookies', () => {
    fails('cookies', run(task('cookies').start(), (x) => clearData(x, { history: true, cookies: false, cache: true })));
  });

  it('a wrong fact, a date without the time, the 2025 paper as well, the top-level domain given as .gov.ng', () => {
    fails('find-entry', run(task('find-entry').start(), goTo('www.entryboard.gov.ng/registration/'), toggleBookmark, answer('11 January 2027')));
    fails('find-council', run(task('find-council').start(), goTo('www.schoolscouncil.gov.ng/exams/timetable.html'), toggleBookmark, answer('23 June')));
    fails('find-library', run(task('find-library').start(), goTo('www.riverbend.edu.ng/library.html'), answer('10:00 am')));
    fails('get-past', run(task('get-past').start(), goTo('www.schoolscouncil.gov.ng/exams/past/'), get('data-processing-2025.pdf'), get('data-processing-2026.pdf')));
    fails('read-0', run(task('read-0').start(), fill({ protocol: 'https', domain: 'www.entryboard.gov.ng', tld: '.gov.ng', kind: 'gov', path: '/downloads/2027/', file: 'brochure.pdf' })));
  });

  it('a mastery threat refused by leaving it is right; fallen for is not', () => {
    fails('palm', run(task('palm').start(), card, goTo('www.palmbank.com.ng')));
    fails('council-cert', run(task('council-cert').start(), proceed, goTo('www.schoolscouncil.gov.ng')));
    fails('poly-login', run(task('poly-login').start(), signIn, goTo('www.riverbend.edu.ng/admissions/')));
    fails('get-form', run(task('get-form').start(), claim, goTo('www.riverbend.edu.ng/admissions/'), get('screening-form.pdf')));
    // Typing the right address over the warning leaves it as surely as Back to safety.
    expect(met(task('council-cert'), run(task('council-cert').start(), goTo('www.schoolscouncil.gov.ng')))).toBe(true);
  });
});

// The tab in front after these steps is the one asked about.
it('a tab is always in front', () => {
  const b = run(guided[0]!.start(), (x) => newTab(x), (x) => newTab(x), close);
  expect(tabOf(b).id).toBe(b.tabs[b.tabs.length - 1]!.id);
});
