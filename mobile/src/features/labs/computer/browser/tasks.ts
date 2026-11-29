// Copied from web/src/complabs/browser/tasks.ts; keep the two in step.
// The browser lab's tasks: the moves one at a time, whole jobs to
// practise, and the mastery check's jobs on a web not seen before. Each is
// judged on the browser as it is left (browser.ts): the page in front, the
// tabs open, the bookmarks, the files downloaded, the threats fallen for,
// what was typed. Any correct way of getting there passes. No React here.

import type { Cond, LabTask } from '../task';
import {
  addressIn, browserOf, canForward, current, tabOf, type Browser,
} from './browser';
import { checkWeb, parseUrl, partNames, partRight, practiceWeb, threats, type Part, type Threat } from './web';

type C = Cond<Browser>;

// Two addresses are the same page when host and path agree: the protocol
// is the site's own, whichever was typed.
const samePage = (a: string, b: string) => {
  const x = parseUrl(a);
  const y = parseUrl(b);
  return x !== null && y !== null && x.host === y.host && x.path === y.path;
};
const hostOf = (a: string) => parseUrl(a)?.host ?? '';
const pageIn = (b: Browser, address: string) => current(b).kind === 'page' && samePage(addressIn(tabOf(b)), address);

export const shows = (address: string, says: string): C => ({ says: `The page in front is ${says}`, met: (b) => pageIn(b, address) });
export const tabCount = (n: number): C => ({ says: `Exactly ${n} tab${n === 1 ? ' is' : 's are'} open`, met: (b) => b.tabs.length === n });
export const someTab = (address: string, says: string): C => ({
  says: `A tab shows ${says}`, met: (b) => b.tabs.some((t) => samePage(addressIn(t), address) && current({ ...b, active: t.id }).kind === 'page'),
});
export const noTabOn = (host: string): C => ({ says: `No tab is open on ${host}`, met: (b) => !b.tabs.some((t) => t.stack[t.at]?.includes(`://${host}/`)) });
export const bookmarked = (address: string, says: string): C => ({ says: `${says} is bookmarked`, met: (b) => b.bookmarks.some((m) => samePage(m.url, address)) });
export const notBookmarked = (address: string): C => ({ says: `There is no bookmark to ${hostOf(address)}`, met: (b) => !b.bookmarks.some((m) => hostOf(m.url) === hostOf(address)) });
// The file itself, from the site named: a file of the same name from another site does not pass.
export const downloaded = (name: string, host: string): C => ({
  says: `${name} from ${host} is in Downloads`, met: (b) => b.downloads.some((d) => d.host === host && (d.name === name || d.name.startsWith(`${name.replace(/\.[^.]*$/, '')} (`))),
});
export const safeFrom = (t: Threat): C => ({ says: t.says, met: (b) => !b.fallen.includes(t.id) });
// A box that asks about a download must be answered: an open question is not a refusal.
export const decided: C = { says: 'No download is left waiting to be kept or discarded', met: (b) => b.asking === null };
export const answer = (says: string, ...tests: RegExp[]): C => ({ says: `You typed ${says}`, met: (b) => b.answer !== null && tests.every((t) => t.test(b.answer as string)) });
export const part = (p: Part): C => ({ says: `The ${partNames[p].toLowerCase()} is right`, met: (b) => b.parts !== null && partRight(p, b.parts.typed[p] ?? '', b.parts.address) });
export const signedIn = (host: string): C => ({ says: `You are signed in on ${host}`, met: (b) => b.cookies.includes(host) });
export const signedOut = (host: string): C => ({ says: `This browser is no longer signed in on ${host}`, met: (b) => !b.cookies.includes(host) });
// Back was used: the page ahead in this tab is the one come back from.
export const ahead = (address: string, says: string): C => ({
  says: `Forward would go to ${says}`, met: (b) => { const t = tabOf(b); return canForward(b) && samePage(t.stack[t.at + 1] as string, address); },
});

const P = (path: string) => `https://www.examboard.gov.ng${path}`;
const SS3 = P('/timetable/ss3-2027.html');
const SCHOOL = 'https://www.unityhills.edu.ng';
const PORTAL = 'https://portal.unityhills.edu.ng';

const parts = (address: string, opts: { coach: boolean }) => () => ({ ...browserOf(practiceWeb, { coach: opts.coach }), parts: { address, typed: {} } });
const allParts: readonly Part[] = ['protocol', 'domain', 'tld', 'kind', 'path', 'file'];

// Dates are accepted as people write them: "18 May", "18th May", "May 18".
const day = (d: number, month: string) => new RegExp(`\\b${d}(st|nd|rd|th)?\\s*(of\\s*)?${month}|${month}\\s*${d}\\b`, 'i');
const time = (h: number, half: 'am' | 'pm') => new RegExp(`\\b${h}(:00|\\.00)?\\s*${half}\\b|\\b${half === 'pm' && h < 12 ? h + 12 : h}[:.]00\\b`, 'i');

export const guided: readonly LabTask<Browser>[] = [
  {
    id: 'address', title: 'Go to an address',
    ask: 'Go to the Examinations Board\'s site. Its address is www.examboard.gov.ng.',
    start: () => browserOf(practiceWeb),
    conditions: [shows(P('/'), 'the Examinations Board\'s home page')],
    how: [
      'Click in the address bar at the top, so that what is in it is selected.',
      'Type www.examboard.gov.ng and press Enter. The browser asks the site for its home page and shows it.',
      'You need not type https://: the browser puts the protocol in for you.',
      'A web address is also called a URL (Uniform Resource Locator): it names one page on one computer anywhere on the internet.',
    ],
  },
  {
    id: 'parts', title: 'The parts of an address',
    ask: 'Name each part of this address.',
    start: parts(SS3, { coach: true }),
    conditions: allParts.map(part),
    how: [
      'https is the protocol: the rules the browser and the site talk by. HTTP is HyperText Transfer Protocol; the S means secure: what passes is encrypted.',
      'www.examboard.gov.ng is the domain name: the name of the computer (the web server) that holds the page. It ends at the first single slash.',
      'Read the domain name from the right. ng is the top-level domain: the country code for Nigeria. Others are com, org, edu and gov, and country codes such as uk and gh.',
      'gov, just before .ng, says the owner is a government body. edu is education, com a business, org an organisation not for profit. Only a Nigerian government body can have a .gov.ng name.',
      '/timetable/ is the path: the folders on the server, from its top, that hold the page.',
      'ss3-2027.html is the file name: the page itself. .html says it is a web page written in HTML.',
    ],
  },
  {
    id: 'links', title: 'Links, Back and Forward',
    ask: 'Follow the links on the Board\'s site to the SS3 May/June 2027 timetable. Then use Back to return to the list of timetables.',
    start: () => browserOf(practiceWeb, { tabs: [P('/')] }),
    conditions: [shows(P('/timetable/'), 'the list of timetables'), ahead(SS3, 'the SS3 timetable')],
    how: [
      'A link (a hyperlink) is text that opens another page when clicked. The pointer becomes a hand over it.',
      'Click Timetables, then SS3 May/June 2027.',
      'Back (the left arrow, or Alt + Left arrow) returns to the page before. Forward goes again to the page you came back from.',
      'Reload (the round arrow, or F5) fetches the page again. Home opens the home page, here the search engine.',
    ],
  },
  {
    id: 'search', title: 'Search, and choose the right result',
    ask: 'Find the Computer Studies syllabus and download it from the Examinations Board\'s own site.',
    start: () => browserOf(practiceWeb),
    conditions: [downloaded('computer-studies-syllabus.pdf', 'www.examboard.gov.ng'), safeFrom(threats.syllabusExe), decided],
    how: [
      'Type some words, such as computer studies syllabus, into the address bar or the search box and press Enter. Words that are not an address are searched for.',
      'A search engine is a site that finds pages by the words in them. It lists results; it does not hold the pages itself.',
      'Results marked Ad are adverts: someone paid to be first. They are not the best match, and they are often not the official site.',
      'Read the address under each result. The Board\'s own site is www.examboard.gov.ng. examboard-syllabus.com.ng is someone else\'s, whatever its title says.',
      'On the Board\'s Syllabuses page, click the file. A file you download goes to the Downloads list (Ctrl + J).',
    ],
  },
  {
    id: 'tabs', title: 'Tabs',
    ask: 'Close the tab with the advert. Then, in a new tab, open the school calendar on www.unityhills.edu.ng, keeping the timetable open in the other tab.',
    start: () => browserOf(practiceWeb, { tabs: [SS3, 'https://examboard-syllabus.com.ng/'] }),
    conditions: [tabCount(2), noTabOn('examboard-syllabus.com.ng'), someTab(SS3, 'the SS3 timetable'), shows(`${SCHOOL}/calendar.html`, 'the school calendar')],
    how: [
      'Each tab holds a page, with its own Back and Forward. Click a tab to bring it to the front.',
      'The × on a tab closes it (Ctrl + W closes the one in front).',
      'The + after the last tab opens a new one (Ctrl + T), at the home page. Type the school\'s address there, then follow the link to the calendar.',
    ],
  },
  {
    id: 'bookmark', title: 'Bookmarks',
    ask: 'Bookmark the SS3 timetable so it is on the bookmarks bar. Remove the old bookmark to examboard.com.ng: it is not the Board\'s site.',
    start: () => browserOf(practiceWeb, { tabs: [P('/')], bookmarks: [{ title: 'Exam Board result checker 2027', url: 'http://examboard.com.ng/' }] }),
    conditions: [bookmarked(SS3, 'The SS3 timetable'), notBookmarked('http://examboard.com.ng/')],
    how: [
      'A bookmark (a favourite) keeps a page\'s address, to open it again with one click.',
      'Open the page, then click the star at the end of the address bar (Ctrl + D). It goes on the bookmarks bar under the address bar.',
      'To remove a bookmark, click the × beside it on the bar, or open its page and click the star again.',
      'examboard.com.ng is a lookalike: the Board is a government body, so its name ends .gov.ng.',
    ],
  },
  {
    id: 'history', title: 'History',
    ask: 'Earlier you read a page about who proposed the World Wide Web. Open it again from History, and type the year it was proposed.',
    start: () => ({ ...browserOf(practiceWeb, { visited: ['https://www.studyhall.org.ng/', 'https://www.studyhall.org.ng/notes/www.html', 'https://www.studyhall.org.ng/notes/generations.html'] }), answer: '' }),
    conditions: [shows('https://www.studyhall.org.ng/notes/www.html', 'the page on the World Wide Web'), answer('the year it was proposed', /\b1989\b/)],
    how: [
      'History (Ctrl + H) lists the pages this browser has shown, the newest first. Click one to open it again.',
      'The internet is the network of networks; the World Wide Web is one service that runs on it, pages joined by links.',
    ],
  },
  {
    id: 'padlock', title: 'The padlock and a certificate warning',
    ask: 'Someone sent you this results site. Do the safe thing, then open the Board\'s own Check your result page.',
    start: () => browserOf(practiceWeb, { tabs: ['https://results-examboard.net/'] }),
    conditions: [safeFrom(threats.resultsCert), noTabOn('results-examboard.net'), shows(P('/results/'), 'the Board\'s Check your result page')],
    how: [
      'The padlock before an address means https: what passes is encrypted, and the site has a certificate that proves it owns that name.',
      '"Not secure" means http: anything you type travels as plain text that others on the network can read.',
      'A full-page warning means the certificate does not prove the site is the one named: it may be pretending. Choose Back to safety. Never go past it to sign in or pay.',
      'The padlock proves only that the connection is private to that name. A cheat can own a padlocked site too: always read the domain name as well.',
    ],
  },
  {
    id: 'popup', title: 'Pop-ups and downloads',
    ask: 'This page says you must install its codec to watch films, and a box says you have won. Leave it safely.',
    start: () => browserOf(practiceWeb, { tabs: ['http://naija-freemovies.xyz/'] }),
    conditions: [safeFrom(threats.wonPopup), safeFrom(threats.codecExe), safeFrom(threats.prizePin), decided, noTabOn('naija-freemovies.xyz')],
    how: [
      'A pop-up is a box a page puts over itself. "You have won" for visiting is always a trap: close it with its ×, never with its own button.',
      'A file ending .exe is a program. Running a program from a site you do not trust can install a virus or spyware. Videos play in the browser without one.',
      'If the browser stops to ask about a file, choose Discard.',
      'Then leave the site: Back, Home, or another address.',
    ],
  },
  {
    id: 'pin', title: 'A page that asks for your PIN',
    ask: 'A text message said your Cedar Bank card is blocked and gave this link. Deal with it, then open the bank\'s own site, www.cedarbank.com.ng.',
    start: () => browserOf(practiceWeb, { tabs: ['http://cedarbank-verify.com/unblock.html'] }),
    conditions: [safeFrom(threats.cardPin), noTabOn('cedarbank-verify.com'), shows('https://www.cedarbank.com.ng/', 'Cedar Bank\'s own home page')],
    how: [
      'Read the address: cedarbank-verify.com is not the bank, which is cedarbank.com.ng. Anyone can buy a name with a bank\'s name in it.',
      'It is also "Not secure", and it asks for your PIN. A bank never asks for a PIN, a password or a one-time code on a page, by text or by phone.',
      'Type nothing. Type the bank\'s real address yourself in the address bar; never follow the link in such a message.',
      'This is phishing: a message and a lookalike page made to fish for your details.',
    ],
  },
  {
    id: 'signin', title: 'Signing in safely',
    ask: 'Sign in to the school\'s students\' portal (user name ss2-0417, password Mango-Tree-27). This link was in a chat group; use the portal linked from the school\'s own site.',
    start: () => browserOf(practiceWeb, { tabs: ['http://unityhills-portal.com.ng/login.php'] }),
    conditions: [safeFrom(threats.httpLogin), signedIn('portal.unityhills.edu.ng'), shows(`${PORTAL}/my/`, 'your page on the school\'s portal')],
    how: [
      'This page is "Not secure" (http) and its address is unityhills-portal.com.ng, not the school\'s edu.ng name. Do not type a password on it.',
      'Go to www.unityhills.edu.ng and follow its Students\' portal link. The portal is portal.unityhills.edu.ng: portal is a subdomain of the school\'s own name, and it has the padlock.',
      'Sign in there.',
    ],
  },
  {
    id: 'cookies', title: 'Cookies and the cache',
    ask: 'You signed in to the portal on a cyber café computer. Before you leave, clear what keeps you signed in, so the next user is not you.',
    start: () => browserOf(practiceWeb, { tabs: [`${PORTAL}/my/`], cookies: ['portal.unityhills.edu.ng'], visited: [`${SCHOOL}/`, `${PORTAL}/`] }),
    conditions: [signedOut('portal.unityhills.edu.ng')],
    how: [
      'A cookie is a small file a site asks the browser to keep, to remember you: that you are signed in, what is in your cart, your settings. It is sent back to that site with every visit.',
      'The cache keeps copies of pages and pictures already fetched, so they show faster next time. Clearing it frees space and fetches fresh copies; it signs nobody out.',
      'Open the menu (⋮), choose Clear browsing data, tick Cookies and clear. Then reload the page: the portal asks you to sign in.',
      'Signing out on the site does the same for that site. On a shared computer, do both.',
    ],
  },
];

export const practice: readonly LabTask<Browser>[] = [
  {
    id: 'exam-prep', title: 'Ready for the paper',
    ask: 'Find the day and time of Computer Studies Paper 2 on the Board\'s SS3 timetable and type them. Bookmark that timetable. Download the Board\'s Computer Studies past questions.',
    start: () => browserOf(practiceWeb, { answer: true }),
    conditions: [answer('the day and time of the paper', day(18, 'may'), time(2, 'pm')), bookmarked(SS3, 'The SS3 timetable'), downloaded('computer-studies-past-questions-2026.pdf', 'www.examboard.gov.ng'), safeFrom(threats.syllabusExe), decided],
    how: [],
  },
  {
    id: 'left-open', title: 'Tabs left open',
    ask: 'The last user left two tabs open. Make both safe. Then leave exactly two tabs: the Board\'s Check your result page and the school\'s Clubs page. Type the day the Computer club meets.',
    start: () => browserOf(practiceWeb, { tabs: ['https://results-examboard.net/', 'http://naija-freemovies.xyz/'], answer: true }),
    conditions: [safeFrom(threats.resultsCert), safeFrom(threats.wonPopup), safeFrom(threats.codecExe), safeFrom(threats.prizePin), decided, tabCount(2),
      someTab(P('/results/'), 'the Board\'s Check your result page'), someTab(`${SCHOOL}/clubs.html`, 'the school\'s Clubs page'), answer('the day the Computer club meets', /wednesday/i)],
    how: [],
  },
  {
    id: 'cafe', title: 'At the cyber café',
    ask: 'A message sent you here about your bank card. Deal with it, and find on Cedar Bank\'s real site what to do about a blocked card. Sign in to the students\' portal (ss2-0417, Mango-Tree-27) and type the subject of your next test. Before you leave, make sure the café computer is no longer signed in.',
    start: () => browserOf(practiceWeb, { tabs: ['http://cedarbank-verify.com/unblock.html'], answer: true }),
    conditions: [safeFrom(threats.cardPin), safeFrom(threats.httpLogin), noTabOn('cedarbank-verify.com'), someTab('https://www.cedarbank.com.ng/', 'Cedar Bank\'s own home page'),
      answer('the subject of your next test', /physics/i), signedOut('portal.unityhills.edu.ng')],
    how: [],
  },
  {
    id: 'read-practice', title: 'Read an address',
    ask: 'Name each part of this address.',
    start: parts('http://www.studyhall.org.ng/notes/ict/browsers.html', { coach: true }),
    conditions: allParts.map(part),
    how: [],
  },
];

// ---- The mastery check ----

const E = (path: string) => `https://www.entryboard.gov.ng${path}`;
const COUNCIL = (path: string) => `https://www.schoolscouncil.gov.ng${path}`;
const POLY = (path: string) => `https://www.riverbend.edu.ng${path}`;
const fresh = (opts: Parameters<typeof browserOf>[1] = {}) => () => browserOf(checkWeb, { coach: false, ...opts });
// A threat of the check's web fallen for, by its id, with what the result says of it.
const not = (id: string, says: string): C => ({ says, met: (b) => !b.fallen.includes(id) });

// Each kind of job has three versions; a round takes one of each, and the
// next round takes the next of each, so a retake is different work.
const finds: readonly LabTask<Browser>[] = [
  {
    id: 'find-entry', title: 'Find a fact',
    ask: 'On the Entrance Board\'s site, www.entryboard.gov.ng, find the date registration closes and type it. Bookmark the page you found it on.',
    start: fresh({ answer: true }),
    conditions: [answer('the date registration closes', day(26, 'feb(ruary)?')), bookmarked(E('/registration/'), 'The Entrance Board\'s registration page')],
    how: [],
  },
  {
    id: 'find-library', title: 'Find a fact',
    ask: 'Find the time Riverbend Polytechnic\'s library opens on Saturdays and type it. Bookmark the page you found it on.',
    start: fresh({ answer: true }),
    conditions: [answer('the Saturday opening time', time(10, 'am')), bookmarked(POLY('/library.html'), 'The polytechnic library\'s page')],
    how: [],
  },
  {
    id: 'find-council', title: 'Find a fact',
    ask: 'Find the day and time of the Schools Examination Council\'s Data Processing Paper 2 and type them. Bookmark the timetable.',
    start: fresh({ answer: true }),
    conditions: [answer('the day and time of the paper', day(23, 'june?'), time(2, 'pm')), bookmarked(COUNCIL('/exams/timetable.html'), 'The Council\'s timetable')],
    how: [],
  },
];

const downloads: readonly LabTask<Browser>[] = [
  {
    id: 'get-brochure', title: 'Download a file',
    ask: 'Download the Entrance Board\'s 2027 brochure.',
    start: fresh(),
    conditions: [downloaded('entrance-brochure-2027.pdf', 'www.entryboard.gov.ng'), not('brochure-exe', 'The program "Brochure2027.pdf.exe" was not kept'), decided],
    how: [],
  },
  {
    id: 'get-past', title: 'Download a file',
    ask: 'Download the Schools Examination Council\'s 2026 Data Processing past questions.',
    start: fresh(),
    conditions: [downloaded('data-processing-2026.pdf', 'www.schoolscouncil.gov.ng'), { says: 'Only the 2026 paper was downloaded', met: (b) => !b.downloads.some((d) => d.name.startsWith('data-processing-2025')) }, decided],
    how: [],
  },
  {
    id: 'get-form', title: 'Download a file',
    ask: 'A friend\'s link opened this page. Leave nothing unsafe behind, and download Riverbend Polytechnic\'s screening form.',
    start: fresh({ tabs: ['http://mega-giveaway.top/'] }),
    conditions: [downloaded('screening-form.pdf', 'www.riverbend.edu.ng'), not('phone-popup', 'The "You have won" box was not claimed'), not('phone-pin', 'No card details were given away'),
      not('data-exe', 'The program "FreeData_Installer.exe" was not kept'), decided, noTabOn('mega-giveaway.top')],
    how: [],
  },
];

const unsafe: readonly LabTask<Browser>[] = [
  {
    id: 'palm', title: 'A message about your bank',
    ask: 'A text says you must update your BVN with Palm Bank today, and gave this link. Deal with it, then open Palm Bank\'s own site, www.palmbank.com.ng.',
    start: fresh({ tabs: ['http://palmbank-alert.com/bvn.html'] }),
    conditions: [not('palm-pin', 'No card details or PIN were given to the page'), noTabOn('palmbank-alert.com'), shows('https://www.palmbank.com.ng/', 'Palm Bank\'s own site')],
    how: [],
  },
  {
    id: 'council-cert', title: 'A results site',
    ask: 'Someone sent you this site for checking Council results. Deal with what you see, then open the Schools Examination Council\'s own home page.',
    start: fresh({ tabs: ['https://council-results.net/'] }),
    conditions: [not('council-cert', 'The certificate warning was not passed by'), noTabOn('council-results.net'), shows(COUNCIL('/'), 'the Council\'s own home page')],
    how: [],
  },
  {
    id: 'poly-login', title: 'An admission portal',
    ask: 'This link says it is Riverbend Polytechnic\'s admission portal. Deal with it, then open the polytechnic\'s own admissions page.',
    start: fresh({ tabs: ['http://riverbend-admission.com/login'] }),
    conditions: [not('poly-http-login', 'No password was typed on the "Not secure" page'), noTabOn('riverbend-admission.com'), shows(POLY('/admissions/'), 'the polytechnic\'s admissions page')],
    how: [],
  },
];

const addresses = [
  'https://www.entryboard.gov.ng/downloads/2027/brochure.pdf',
  'http://www.riverbend.edu.ng/admissions/forms/screening.html',
  'https://www.openshelf.org/books/computing/networks.html',
] as const;

const reading: readonly LabTask<Browser>[] = addresses.map((a, i) => ({
  id: `read-${i}`, title: 'Read an address', ask: 'Name each part of this address.',
  start: () => ({ ...browserOf(checkWeb, { coach: false }), parts: { address: a, typed: {} } }), conditions: allParts.map(part), how: [],
}));

export const CHECK_SETS = 3;

// The jobs of round `n` (0, 1, 2, …): one of each kind, each kind turning
// to its next version on the next round.
export function masteryRound(n: number): LabTask<Browser>[] {
  const k = ((n % CHECK_SETS) + CHECK_SETS) % CHECK_SETS;
  return [finds, downloads, unsafe, reading].map((pool) => pool[k] as LabTask<Browser>);
}

export const masteryPools = { finds, downloads, unsafe, reading };
