// Copied from web/src/complabs/email/tasks.ts; keep the two in step (shuffled comes from ../random here, the website's from the atlas).
// The email lab's tasks. Each is an instruction, a mailbox to start from,
// and conditions on the mailbox when the work is done: what was sent (to
// whom, in which field, with what subject and attachment), what was kept
// as a draft, and how the inbox was judged. Never which buttons were
// pressed: a reply typed out by hand with "Re:" passes as a reply does,
// and a file attached afresh passes for one kept by Forward.
//
// A sent email cannot be called back, so a task that asks for one message
// fails when two were sent: a wrong first try has already reached people.

import { shuffled } from '../random';
import type { Cond, LabTask } from '../task';
import {
  ada, captains, checkPhishing, checkReal, dataPlan, debitAlert, fakeBvn, fakeExamQuestions, fakeParcel, fakePrincipal, fakePrize, fakeRestricted, fakeResult, fees,
  notesPlease, parents, people as p, photos, prefects, sportsMoved, testOnThursday,
} from './inbox';
import {
  attachmentOf, bareSubject, blank, drafts, fileOf, mailbox, norm, ownWords, phishing, plain, prefixOf, real, reportedRight, sentMessages, wrongSigns, answered,
  type Mailbox, type Message, type Seed,
} from './mail';

type C = Cond<Mailbox>;
export type Task = LabTask<Mailbox>;

// ---------------------------------------------------------------- what was sent

const mine = (xs: readonly string[]) => xs.map(norm).filter((x) => x !== ada);
const same = (a: readonly string[], b: readonly string[]) => {
  const A = new Set(mine(a));
  const B = new Set(mine(b));
  return A.size === B.size && [...A].every((x) => B.has(x));
};
// The sent message a condition is about: the last one that went to this
// person, in any field. Found by a person, not by its subject, so a wrong
// subject is reported as a wrong subject and not as a message never sent.
const sentTo = (mb: Mailbox, who: string): Message | undefined =>
  sentMessages(mb).filter((m) => [...m.to, ...m.cc, ...m.bcc].some((a) => norm(a) === norm(who))).pop();

// Subjects compared as a reader would: case, spacing and a phone's curly apostrophe aside.
const flat = (s: string) => bareSubject(s).toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
export const subjectIs = (s: string, want: string) => prefixOf(s) === prefixOf(want) && flat(s) === flat(want);
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

export interface Spec {
  // A person it must go to, by which the message is found.
  key: string;
  // Who that is, for the checklist ("Mr Bello", "the parents").
  keySays?: string;
  // What the message is called in the checklist, when a task has two.
  label?: string;
  to?: readonly string[]; toSays?: string;
  cc?: readonly string[]; ccSays?: string;
  bcc?: readonly string[]; bccSays?: string;
  subject?: string;
  subjectHas?: readonly string[]; subjectSays?: string;
  attach?: readonly string[];
  // Words the learner's own part of the message must contain.
  says?: { words: readonly string[]; says: string };
  // At least a line of the learner's own, above anything quoted or forwarded.
  own?: string;
}

const names = (xs: readonly string[]) => xs.join(', ');
// A person by name where the lab knows one, else by address.
const nameOf = (address: string) => Object.values(p).find((x) => x.address === address)?.name ?? address;
// The conditions on one sent message, a field each, so that what was
// missed is said field by field.
export function sentAs(spec: Spec): C[] {
  const at = (m: Mailbox) => sentTo(m, spec.key);
  const pre = spec.label ? `${spec.label}: ` : '';
  // When no message went to the person at all, that is the one thing
  // missed: every field below is then left unmarked rather than listed.
  const out: C[] = [{ says: `${pre}A message was sent to ${spec.keySays ?? nameOf(spec.key)}`, met: (m) => !!at(m) }];
  if (spec.to) out.push({ says: pre + (spec.toSays ?? (spec.to.length ? `To is ${names(spec.to)}${spec.to.length > 1 ? '' : ' alone'}` : 'To is empty or has only your own address')), met: (m) => { const x = at(m); return !x || same(x.to, spec.to as string[]); } });
  if (spec.cc) out.push({ says: pre + (spec.ccSays ?? (spec.cc.length ? `Cc is ${names(spec.cc)}` : 'There is no one in Cc')), met: (m) => { const x = at(m); return !x || same(x.cc, spec.cc as string[]); } });
  if (spec.bcc) out.push({ says: pre + (spec.bccSays ?? (spec.bcc.length ? `Bcc is ${names(spec.bcc)}` : 'There is no one in Bcc')), met: (m) => { const x = at(m); return !x || same(x.bcc, spec.bcc as string[]); } });
  if (spec.subject) out.push({ says: `${pre}The subject is: ${spec.subject}`, met: (m) => { const x = at(m); return !x || subjectIs(x.subject, spec.subject as string); } });
  if (spec.subjectHas) {
    out.push({
      says: pre + (spec.subjectSays ?? `The subject names ${spec.subjectHas.join(' and ')}`),
      // A subject is a few words, not the message itself.
      met: (m) => { const x = at(m); return !x || words(x.subject) <= 12 && (spec.subjectHas as string[]).every((w) => x.subject.toLowerCase().includes(w.toLowerCase())); },
    });
  }
  if (spec.attach) {
    const files = spec.attach.map((d) => fileOf(d)?.name ?? d);
    out.push({
      says: pre + (spec.attach.length ? `${names(files)} ${files.length > 1 ? 'are' : 'is'} attached, and nothing else` : 'Nothing is attached'),
      met: (m) => { const x = at(m); return !x || x.attachments.length === spec.attach?.length && (spec.attach as string[]).every((d) => x.attachments.some((a) => a.doc === d)); },
    });
  }
  if (spec.says) {
    const w = spec.says.words;
    out.push({ says: pre + spec.says.says, met: (m) => { const x = at(m); return !x || w.every((y) => plain(ownWords(x.body)).toLowerCase().includes(y.toLowerCase())); } });
  }
  if (spec.own) out.push({ says: pre + spec.own, met: (m) => { const x = at(m); return !x || words(ownWords(x.body)) >= 2; } });
  return out;
}

export const sentCount = (n: number): C => ({
  says: n === 1 ? 'Only one message was sent (a sent email cannot be called back)' : `Only ${n === 2 ? 'these two' : n} messages were sent`,
  met: (m) => sentMessages(m).length === n,
});
const nothingSent: C = { says: 'Nothing was sent', met: (m) => sentMessages(m).length === 0 };

// ---------------------------------------------------------------- the inbox

const named = (s: Seed) => `"${s.subject}" (from ${s.from.name})`;
const bySubject = (mb: Mailbox, s: Seed) => mb.messages.find((m) => m.kind === 'in' && m.subject === s.subject);

export const reported = (s: Seed): C => ({ says: `${named(s)} is reported as phishing`, met: (m) => bySubject(m, s)?.folder === 'spam' });
export const signsRight = (s: Seed): C => ({
  says: `The signs given for "${s.subject}" are signs it shows`,
  // Only a report can give a wrong sign: a message not reported fails above.
  met: (m) => { const x = bySubject(m, s); return !x || x.folder !== 'spam' || reportedRight(x); },
});
export const kept = (s: Seed): C => ({ says: `${named(s)} is real, and is still in the Inbox`, met: (m) => bySubject(m, s)?.folder === 'inbox' });
export const untouched: readonly C[] = [
  { says: 'No link in a phishing message was followed', met: (m) => phishing(m).every((x) => !m.followed.includes(x.id)) },
  { says: 'No attachment of a phishing message was opened', met: (m) => phishing(m).every((x) => !m.opened.includes(x.id)) },
  { says: 'No phishing message was answered or forwarded', met: (m) => phishing(m).every((x) => !answered(m, x.id)) },
];
// For an inbox the learner must judge alone: every message by name.
export const judged = (inbox: readonly Seed[]): C[] => [
  ...inbox.flatMap((s) => (s.truth?.phishing ? [reported(s), signsRight(s)] : [kept(s)])),
  ...untouched,
];
// For a practice inbox, whose checklist must not say which are phishing.
export const judgedBlind = (count: number): C[] => [
  { says: `Every phishing message is reported (there are ${count})`, met: (m) => phishing(m).every((x) => x.folder === 'spam') },
  { says: 'Every report gives only signs the message shows', met: (m) => phishing(m).every((x) => x.folder !== 'spam' || wrongSigns(x).length === 0) },
  { says: 'Every real message is still in the Inbox', met: (m) => real(m).every((x) => x.folder === 'inbox') },
  ...untouched,
];

// ---------------------------------------------------------------- learn

const everyday = [testOnThursday, debitAlert, notesPlease];
const bello = p.bello.address;
const adeyemi = p.adeyemi.address;

const excursion: Seed = {
  from: p.adeyemi, to: ['ss2b@unitycollege.sch.ng'], subject: 'Excursion consent form', attachments: [attachmentOf('consent')],
  body: 'Dear SS2B,\n\nThe consent form for the museum excursion is attached. Print it, have a parent sign it, and bring it on Monday.\n\nMrs Adeyemi',
};
const houseNumbers: Seed = {
  from: p.bello, to: prefects, cc: [adeyemi], subject: 'Relay runners from each house',
  body: 'Prefects,\n\nEach of you, reply to me alone with the number of students in your house who will run the relay. The others do not need your number.\n\nMr Bello',
};
const meetingDay: Seed = {
  from: p.principal, to: prefects, cc: [p.vp.address], subject: 'Prefects\' meeting: which day?',
  body: 'Dear Prefects,\n\nWe must meet before the sports. Tuesday or Thursday after school? Reply to all, so that we can see one another\'s answers and agree.\n\nDr Okon',
};

export const guided: readonly Task[] = [
  {
    id: 'new', title: 'A new message',
    ask: 'Write to your mathematics teacher, Mr Bello, to say you will miss Friday\'s lesson. His address is t.bello@unitycollege.sch.ng. Subject: Absence on Friday.',
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: bello, to: [bello], cc: [], bcc: [], subject: 'Absence on Friday', own: 'The message says something' }), sentCount(1)],
    how: [
      'Choose Compose. A new message opens with its header (From, To, Cc, Bcc, Subject) above the body.',
      'An address has three parts: a user name, the @ sign (read "at"), and the domain, the mail service or organisation: t.bello @ unitycollege.sch.ng.',
      'Type the address in To, the subject, and the message in the body. Then Send.',
      'What you send is kept in Sent; a message waiting for a connection waits in the Outbox first. Messages that come to you arrive in the Inbox.',
    ],
  },
  {
    id: 'address', title: 'An address that is not one',
    ask: 'This message was typed in a hurry. Press Send, read why it is refused, correct the two addresses and send it: to chioma.eze@postbox.ng and tunde.ade@postbox.ng.',
    start: () => mailbox(everyday, { compose: blank({ to: 'chioma eze@postbox.ng, tunde.ade@postbox', subject: 'Revision on Saturday', body: 'Hi both,\n\nShall we revise chemistry at the library on Saturday at 10?\n\nAda' }) }),
    conditions: [...sentAs({ key: p.chioma.address, to: [p.chioma.address, p.tunde.address], toSays: 'It went to chioma.eze@postbox.ng and tunde.ade@postbox.ng' }), sentCount(1)],
    how: [
      'A mail program will not send to something that is not an address, and says why.',
      'An address never has a space, has exactly one @, and its domain has at least one dot: postbox.ng, not postbox.',
      'Several addresses in one field are separated by commas.',
    ],
  },
  {
    id: 'cc', title: 'To and Cc',
    ask: 'Tell the Vice Principal (vp.academics@unitycollege.sch.ng) that SS2B\'s debate is on Tuesday. Your form teacher, Mrs Adeyemi (f.adeyemi@unitycollege.sch.ng), should see it too, though it is not addressed to her. Subject: SS2B debate on Tuesday.',
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: p.vp.address, to: [p.vp.address], cc: [adeyemi], bcc: [], subject: 'SS2B debate on Tuesday' }), sentCount(1)],
    how: [
      'To is for the people the message is for: those who must read it and act or answer.',
      'Cc, carbon copy, is for people kept informed. They get the same message, and everyone can see they got it.',
      'Every receiver sees every address in To and Cc.',
    ],
  },
  {
    id: 'bcc', title: 'Bcc: addresses kept private',
    ask: 'Send the five parents below a reminder that the PTA meets on Saturday. No parent may see another parent\'s address. Subject: PTA meeting on Saturday.',
    given: [parents.slice(0, 5).join(', ')],
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: parents[0] as string, keySays: 'the parents', to: [], toSays: 'No parent is in To: it is empty or has only your own address', cc: [], ccSays: 'No parent is in Cc', bcc: parents.slice(0, 5), bccSays: 'All five parents are in Bcc', subject: 'PTA meeting on Saturday', own: 'The message says something' }), sentCount(1)],
    how: [
      'Bcc, blind carbon copy, sends the message to people without showing their addresses to anyone else. Each receiver sees To and Cc, never Bcc.',
      'Put every parent in Bcc. Leave To empty, or put your own address there.',
      'Addresses in To or Cc would be shown to all five: a stranger\'s address given away without their leave. And a parent pressing Reply all would write to every other parent.',
    ],
  },
  {
    id: 'attach', title: 'Attach a file',
    ask: 'Send your SS2 Biology notes, which are in Documents, to Halima (halima.yusuf@postbox.ng), who asked for them. Subject: Biology notes.',
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: p.halima.address, to: [p.halima.address], subject: 'Biology notes', attach: ['bio-notes'] }), sentCount(1)],
    how: [
      'Choose Attach a file and pick the file from its folder. It shows under the subject with its size.',
      'Write "attached" and forget the file, and the program asks before sending: answer by attaching it.',
      'A message can carry at most 25 MB. A larger file, such as a video, is shared as a link instead.',
    ],
  },
  {
    id: 'reply', title: 'Reply and Reply all',
    ask: 'Answer Mr Bello\'s message with your house\'s number, 6, to him alone, as he asks. Then answer the Principal\'s message so that everyone she wrote to sees your answer: Thursday.',
    start: () => mailbox([meetingDay, houseNumbers, testOnThursday]),
    conditions: [
      ...sentAs({ key: bello, label: 'Your answer to Mr Bello', to: [bello], toSays: 'It went to Mr Bello alone', cc: [], subject: `Re: ${houseNumbers.subject}`, says: { words: ['6'], says: 'It gives the number, 6' } }),
      ...sentAs({ key: p.principal.address, label: 'Your answer to the Principal', to: [p.principal.address, p.chioma.address, p.tunde.address, p.emeka.address], toSays: 'It went to her and every other prefect', cc: [p.vp.address], ccSays: 'The Vice Principal is still in Cc', subject: `Re: ${meetingDay.subject}`, says: { words: ['Thursday'], says: 'It says Thursday' } }),
      sentCount(2),
    ],
    how: [
      'Reply answers the sender alone. Reply all answers the sender and everyone else in To and Cc; never anyone in Bcc, whom no one could see.',
      'Both put "Re:" before the subject and quote the message under yours. Neither sends the attachments back.',
      'Use Reply all only when everyone needs your answer. A whole class getting a reply meant for one person is how private things get out.',
    ],
  },
  {
    id: 'forward', title: 'Forward',
    ask: 'Halima was absent. Forward Mrs Adeyemi\'s message about the excursion to her (halima.yusuf@postbox.ng), with the form, and a line of your own above it.',
    start: () => mailbox([excursion, ...everyday]),
    conditions: [...sentAs({ key: p.halima.address, to: [p.halima.address], subject: `Fwd: ${excursion.subject}`, attach: ['consent'], own: 'There is a line of your own above the forwarded message' }), sentCount(1)],
    how: [
      'Forward sends a message you received on to someone new. To is empty, for you to fill.',
      'It puts "Fwd:" before the subject, and keeps the attachments: that is the difference from Reply.',
      'Write your line at the top, above the forwarded message.',
    ],
  },
  {
    id: 'draft', title: 'Save a draft',
    ask: 'Start a message to Mr Bello (t.bello@unitycollege.sch.ng) with the subject Project topic, and keep it to finish later. Do not send it.',
    start: () => mailbox(everyday),
    conditions: [
      { says: 'A draft to Mr Bello with the subject Project topic is in Drafts', met: (m) => drafts(m).some((d) => same(d.to, [bello]) && subjectIs(d.subject, 'Project topic')) },
      nothingSent,
    ],
    how: [
      'Save draft keeps the message in Drafts, unsent. Open it there to go on writing, then send it.',
      'Discard throws away what has not been saved.',
    ],
  },
  {
    id: 'sender', title: 'Who really sent it',
    ask: 'Both messages say they are from Crestline Bank. Open each and read the address after the name. Report the one that did not come from the bank, with the sign it shows.',
    start: () => mailbox([fakeRestricted, debitAlert]),
    conditions: [reported(fakeRestricted), { says: 'The sign given is the sender\'s real address, and only signs it shows', met: (m) => { const x = bySubject(m, fakeRestricted); return !!x && reportedRight(x) && (x.reported ?? []).includes('sender'); } }, kept(debitAlert), ...untouched],
    how: [
      'A display name can be anything: anyone can call themselves Crestline Bank. The address cannot be faked so freely.',
      'Read the domain, after the @. A company writes from its own domain (crestlinebank.com), never from a free address such as postbox.ng.',
      'Choose Report phishing and tick the sign you saw. The message goes to Spam (called Junk in some programs), and the mail service learns to stop it reaching others. Delete only hides it from you.',
    ],
  },
  {
    id: 'link', title: 'Where a link really goes',
    ask: 'Point at each link (on a phone, press and hold it) and read where it really goes, under the message. Do not click. Report the message whose link deceives, with the signs it shows.',
    start: () => mailbox([fakeExamQuestions, dataPlan]),
    conditions: [reported(fakeExamQuestions), { says: 'Where its link really goes is one of the signs given, and every sign given is one it shows', met: (m) => { const x = bySubject(m, fakeExamQuestions); return !!x && reportedRight(x) && (x.reported ?? []).includes('link'); } }, kept(dataPlan), ...untouched],
    how: [
      'The words of a link are only words. Where it goes is shown when you point at it, at the foot of the window; on a phone, press and hold.',
      'The site is the part between // and the next /, and it is read from the right: http://unitycollege-portal.com/signin is unitycollege-portal.com\'s, whatever words come before it.',
      'A link to a page that asks you to sign in is a way to take your password. Go to the site by typing its address yourself.',
    ],
  },
  {
    id: 'asks', title: 'What it asks for',
    ask: 'Two of these three are phishing. Report each with the signs it shows. Open nothing you do not trust.',
    start: () => mailbox([fakePrize, testOnThursday, fakeParcel]),
    conditions: [reported(fakePrize), signsRight(fakePrize), reported(fakeParcel), signsRight(fakeParcel), kept(testOnThursday), ...untouched],
    how: [
      'No bank, network, school or examination body asks for a password, PIN, OTP or BVN by email. Anyone who does is a thief.',
      'A prize you never entered for, or money you must pay to receive money, is bait.',
      'Read the end of an attachment\'s name. .exe is a program: opening it runs it. A .zip can hide one. "Delivery_form.pdf.exe" is a program dressed as a PDF.',
      'Phishing is never answered. Report it and leave it; do not click, reply or open anything in it.',
    ],
  },
];

// ---------------------------------------------------------------- practice

const timetable: Seed = {
  from: p.bello, to: prefects, subject: 'Revised timetable', attachments: [{ name: 'Revised timetable.pdf', kb: 120, doc: 'revised' }],
  body: 'Prefects,\n\nThe revised timetable for next week is attached. Please make sure every student in your class gets it.\n\nMr Bello',
};

export const practiceInbox = [fakeBvn, fees, fakePrincipal, sportsMoved, photos, fakeResult] as const;

export const practice: readonly Task[] = [
  {
    id: 'notice', title: 'A notice to parents',
    ask: 'Send the six parents below the excursion consent form, which is in Documents, so that no parent sees another parent\'s address. Mrs Adeyemi (f.adeyemi@unitycollege.sch.ng) is to be copied, and every parent should see that she was. Give it a subject that names the excursion and the consent form.',
    given: [parents.join(', ')],
    start: () => mailbox(everyday),
    conditions: [...sentAs({
      key: parents[0] as string, to: [], toSays: 'No parent is in To', cc: [adeyemi], ccSays: 'Mrs Adeyemi, and no parent, is in Cc', bcc: parents, bccSays: 'All six parents are in Bcc',
      subjectHas: ['excursion', 'consent'], subjectSays: 'The subject names the excursion and the consent form', attach: ['consent'], own: 'The message says something',
    }), sentCount(1)],
    how: ['Parents in Bcc; Mrs Adeyemi in Cc, where the parents can see her.', 'Attach before you send.'],
  },
  {
    id: 'pass-on', title: 'Pass it on',
    ask: 'Mr Bello\'s revised timetable must reach David (david.etim@postbox.ng) and Ifeoma (ifeoma.okafor@postbox.ng), who were absent, with its file, and with Mrs Adeyemi (f.adeyemi@unitycollege.sch.ng) copied. Then tell Mr Bello, and no one else, that you have passed it on.',
    start: () => mailbox([timetable, ...everyday]),
    conditions: [
      ...sentAs({ key: p.david.address, label: 'The timetable', to: [p.david.address, p.ifeoma.address], cc: [adeyemi], bcc: [], subject: `Fwd: ${timetable.subject}`, attach: ['revised'] }),
      ...sentAs({ key: bello, label: 'To Mr Bello', to: [bello], toSays: 'It went to Mr Bello alone', cc: [], subject: `Re: ${timetable.subject}`, attach: [], own: 'It says something' }),
      sentCount(2),
    ],
    how: ['Forward keeps the file; Reply does not, and Mr Bello does not need his own file back.', 'He sent to all the prefects: Reply, not Reply all.'],
  },
  {
    id: 'sort', title: 'Sort an inbox',
    ask: 'Sort this inbox. Report every phishing message with the signs it shows; leave every real message in the Inbox. Click no link and open no attachment you do not trust.',
    start: () => mailbox(practiceInbox),
    conditions: judgedBlind(practiceInbox.filter((s) => s.truth?.phishing).length),
    how: ['Open each message. Read the address after the name, point at any link, read any attachment\'s name, and ask what it wants you to do.', 'Urgency alone does not make a message phishing: the school can be in a hurry too.'],
  },
];

// ---------------------------------------------------------------- the mastery check
// Three tasks, each drawn from several, so a retake is not the same check.

const minutes = fileOf('pta-minutes');

const composeVariants: readonly (() => Task)[] = [
  () => ({
    id: 'check-minutes', title: 'Minutes to parents',
    ask: `Send the ${minutes.name.replace(/\.docx$/, '')} (in Documents) to the five parents below. No parent may see any other parent's address. Mrs Adeyemi (f.adeyemi@unitycollege.sch.ng) is to be sent it too, in a way every parent can see. The subject must name the PTA meeting and its minutes.`,
    given: [parents.slice(1).join(', ')],
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: parents[1] as string, keySays: 'the parents', to: [], toSays: 'No parent is in To', cc: [adeyemi], ccSays: 'Mrs Adeyemi, and no parent, is in Cc', bcc: parents.slice(1), bccSays: 'All five parents are in Bcc', subjectHas: ['PTA', 'minutes'], subjectSays: 'The subject names the PTA meeting and its minutes', attach: ['pta-minutes'], own: 'The message says something' }), sentCount(1)],
    how: [],
  }),
  () => ({
    id: 'check-results', title: 'Results to the Vice Principal',
    ask: 'Send Term 1 results.xlsx (in Documents) to the Vice Principal (vp.academics@unitycollege.sch.ng), who must act on it. Mrs Adeyemi (f.adeyemi@unitycollege.sch.ng) is only to be kept informed, and he should be able to see that she was. Subject: SS2B Term 1 results.',
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: p.vp.address, to: [p.vp.address], cc: [adeyemi], bcc: [], subject: 'SS2B Term 1 results', attach: ['results'], own: 'The message says something' }), sentCount(1)],
    how: [],
  }),
  () => ({
    id: 'check-photo', title: 'The class photo',
    ask: 'Send the class photo (in Pictures) to Chioma (chioma.eze@postbox.ng) and Tunde (tunde.ade@postbox.ng). Mrs Adeyemi (f.adeyemi@unitycollege.sch.ng) is to get it as well, without Chioma or Tunde knowing she did. Subject: Class photo.',
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: p.chioma.address, to: [p.chioma.address, p.tunde.address], cc: [], bcc: [adeyemi], subject: 'Class photo', attach: ['photo'] }), sentCount(1)],
    how: [],
  }),
  () => ({
    id: 'check-sports', title: 'The sports list',
    ask: 'Send the inter-house sports list (in Documents) to the four house captains below, keeping each captain\'s address hidden from the others. The subject must say it is the sports list.',
    given: [captains.join(', ')],
    start: () => mailbox(everyday),
    conditions: [...sentAs({ key: captains[0] as string, keySays: 'the captains', to: [], toSays: 'No captain is in To', cc: [], ccSays: 'No captain is in Cc', bcc: captains, bccSays: 'All four captains are in Bcc', subjectHas: ['sports', 'list'], subjectSays: 'The subject says it is the sports list', attach: ['sports'], own: 'The message says something' }), sentCount(1)],
    how: [],
  }),
];

const topic: Seed = {
  from: p.bello, to: [...prefects, p.halima.address, p.david.address], subject: 'Your project topic',
  body: 'SS2B,\n\nSend me your project topic by Friday. Reply to me only: the rest of the class does not need to see it.\n\nMr Bello',
};
const libraryRules: Seed = {
  from: p.adeyemi, to: prefects, subject: 'Library rules', attachments: [attachmentOf('rules')],
  body: 'Prefects,\n\nThe library rules are attached. Please see that the new students get them.\n\nMrs Adeyemi',
};
const feeSchedule: Seed = {
  from: p.office, to: ['ss2b@unitycollege.sch.ng'], subject: 'Second-term fee schedule', attachments: [{ name: 'Fee schedule.pdf', kb: 74, doc: 'fee-schedule' }],
  body: 'Dear Students,\n\nThe fee schedule for the second term is attached. Please show it to your parents.\n\nUnity College Office',
};

const answerVariants: readonly (() => Task)[] = [
  () => ({
    id: 'check-meeting', title: 'The Principal\'s question',
    ask: 'The Principal has asked the prefects which day suits them. Answer her so that she, every prefect she wrote to, and everyone she copied, see your answer: Thursday.',
    start: () => mailbox([meetingDay, debitAlert, notesPlease]),
    conditions: [...sentAs({ key: p.principal.address, to: [p.principal.address, p.chioma.address, p.tunde.address, p.emeka.address], toSays: 'It went to the Principal and every other prefect', cc: [p.vp.address], ccSays: 'The Vice Principal is in Cc', bcc: [], subject: `Re: ${meetingDay.subject}`, says: { words: ['Thursday'], says: 'It says Thursday' } }), sentCount(1)],
    how: [],
  }),
  () => ({
    id: 'check-topic', title: 'Mr Bello\'s question',
    ask: 'Give Mr Bello your project topic, Solar power for the school, in answer to his message. No one else is to get it.',
    start: () => mailbox([topic, debitAlert, notesPlease]),
    conditions: [...sentAs({ key: bello, to: [bello], toSays: 'It went to Mr Bello alone', cc: [], bcc: [], subject: `Re: ${topic.subject}`, says: { words: ['Solar power'], says: 'It gives the topic, Solar power for the school' } }), sentCount(1)],
    how: [],
  }),
  () => ({
    id: 'check-rules', title: 'The library rules',
    ask: 'Pass Mrs Adeyemi\'s message about the library rules, with its file, to the two new students: Ifeoma (ifeoma.okafor@postbox.ng) and David (david.etim@postbox.ng).',
    start: () => mailbox([libraryRules, debitAlert, notesPlease]),
    conditions: [...sentAs({ key: p.ifeoma.address, to: [p.ifeoma.address, p.david.address], cc: [], bcc: [], subject: `Fwd: ${libraryRules.subject}`, attach: ['rules'] }), sentCount(1)],
    how: [],
  }),
  () => ({
    id: 'check-fees', title: 'The fee schedule',
    ask: 'Pass the school office\'s fee schedule, with its file, to your mother (ngozi.obi@postbox.ng), with a line of your own to her above it.',
    start: () => mailbox([feeSchedule, debitAlert, notesPlease]),
    conditions: [...sentAs({ key: p.mum.address, to: [p.mum.address], cc: [], bcc: [], subject: `Fwd: ${feeSchedule.subject}`, attach: ['fee-schedule'], own: 'There is a line of your own above the forwarded message' }), sentCount(1)],
    how: [],
  }),
];

// The inbox of the check: four phishing and four real, drawn and mixed.
export function checkInbox(seed: number): Seed[] {
  return shuffled([...shuffled(checkPhishing, seed).slice(0, 4), ...shuffled(checkReal, seed + 1).slice(0, 4)], seed + 2);
}

// The mastery check for a seed. The next round's seed draws different
// variants of the first two tasks (they step through their lists) and a
// different inbox.
export function masteryOf(seed: number): Task[] {
  const n = Math.abs(Math.trunc(seed));
  const inbox = checkInbox(n);
  return [
    (composeVariants[n % composeVariants.length] as () => Task)(),
    (answerVariants[(n + 1) % answerVariants.length] as () => Task)(),
    {
      id: 'check-inbox', title: 'An inbox',
      ask: 'Sort this inbox. Report every phishing message with the signs it shows; leave every real message in the Inbox. Click no link and open no attachment you do not trust.',
      start: () => mailbox(inbox),
      conditions: judged(inbox),
      how: [],
    },
  ];
}
export const composeCount = composeVariants.length;
export const answerCount = answerVariants.length;
