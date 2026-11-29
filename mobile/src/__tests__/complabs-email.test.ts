// Ported from web/src/complabs/email/email.test.ts (the same cases against the app's copy of the logic;
// jest's expect takes no message, so the website's labels on failures are left out).
import { checkTask } from '@/features/labs/computer/task';
import { captains, checkPhishing, checkReal, dataPlan, debitAlert, fakeExamQuestions, fakeParcel, fakePrize, fakeRestricted, parents, people as p, testOnThursday } from '@/features/labs/computer/email/inbox';
import {
  addressProblem, attach, bareSubject, compose, doubts, edit, hostOf, linksOf, mailbox, messageOf, notSpam, openDraft, ownWords, partsOf, phishing, real, remove, report, respond,
  restore, saveDraft, send, signOrder, splitList, follow, openAttachment, inFolder, type Done, type Mailbox, type Reply, type Sign, type Seed,
} from '@/features/labs/computer/email/mail';
import { answerCount, checkInbox, composeCount, guided, masteryOf, practice, practiceInbox, subjectIs, type Task } from '@/features/labs/computer/email/tasks';

// ---------------------------------------------------------------- moves, as a learner makes them

const must = (r: Done | { ok: false; ask: string[] }): Mailbox => {
  if (!r.ok) throw new Error('why' in r ? r.why : r.ask.join(' '));
  return r.mb;
};
const subjectOf = (mb: Mailbox, subject: string) => mb.messages.find((m) => m.kind === 'in' && m.subject === subject)?.id as number;

// Write a new message and send it, past any question the program asks.
function sendNew(mb: Mailbox, f: { to?: string; cc?: string; bcc?: string; subject?: string; body?: string; files?: string[] }): Mailbox {
  let m = edit(must(compose(mb)), { to: f.to ?? '', cc: f.cc ?? '', bcc: f.bcc ?? '', subject: f.subject ?? '', body: f.body ?? 'Please see this.' });
  for (const d of f.files ?? []) m = must(attach(m, d));
  return must(send(m, true));
}
// Answer a message in the inbox (by subject), adding words above the quote, and send.
function answer(mb: Mailbox, subject: string, kind: Reply, f: { words?: string; to?: string; cc?: string; files?: string[] } = {}): Mailbox {
  let m = must(respond(mb, subjectOf(mb, subject), kind));
  const c = m.compose as NonNullable<Mailbox['compose']>;
  m = edit(m, { body: `${f.words ?? 'Thank you.'}${c.body}`, ...(f.to !== undefined ? { to: f.to } : {}), ...(f.cc !== undefined ? { cc: f.cc } : {}) });
  for (const d of f.files ?? []) m = must(attach(m, d));
  return must(send(m, true));
}
// Report every phishing message of an inbox with its first sign (or these signs).
function sortRight(mb: Mailbox, signsFor: (s: readonly Sign[]) => Sign[] = (s) => [s[0] as Sign]): Mailbox {
  return phishing(mb).reduce((m, x) => must(report(m, x.id, signsFor(x.truth?.signs ?? []))), mb);
}
const done = (t: Task, mb: Mailbox) => checkTask(t, mb).done;
const missed = (t: Task, mb: Mailbox) => checkTask(t, mb).conditions.filter((c) => !c.met).map((c) => c.says);
const task = (list: readonly Task[], id: string) => list.find((t) => t.id === id) as Task;

// ---------------------------------------------------------------- addresses

describe('addresses', () => {
  it('takes real addresses', () => {
    for (const a of ['ada.obi@postbox.ng', 't.bello@unitycollege.sch.ng', 'kemi_balogun+pta@mail.example.com', 'a@b.co']) expect(addressProblem(a)).toBeNull();
  });

  it('refuses what is not an address, and says what is wrong in the learner\'s words', () => {
    expect(addressProblem('chioma eze@postbox.ng')).toMatch(/has a space in it/);
    expect(addressProblem('adaobi.postbox.ng')).toMatch(/has no @/);
    expect(addressProblem('ada@@postbox.ng')).toMatch(/more than one @/);
    expect(addressProblem('@postbox.ng')).toMatch(/nothing before the @/);
    expect(addressProblem('ada@')).toMatch(/nothing after the @/);
    expect(addressProblem('tunde.ade@postbox')).toMatch(/has no dot/);
    expect(addressProblem('ada..obi@postbox.ng')).toMatch(/dot in the wrong place/);
    expect(addressProblem('ada@postbox.ng.')).toMatch(/dot in the wrong place/);
    expect(addressProblem('ada,obi@postbox.ng')).toMatch(/character addresses cannot have: ,/);
    expect(addressProblem('ada@postbox.n9')).toMatch(/proper domain ending/);
  });

  it('splits a field on commas and semicolons, ignoring a trailing one', () => {
    expect(splitList(' a@b.ng, c@d.ng; e@f.ng ,')).toEqual(['a@b.ng', 'c@d.ng', 'e@f.ng']);
  });
});

// ---------------------------------------------------------------- sending

describe('sending', () => {
  const start = () => mailbox([]);

  it('refuses a message with no one to send it to, and one with a wrong address, keeping it open', () => {
    const open = edit(must(compose(start())), { subject: 'Hi', body: 'Hello' });
    expect(send(open)).toEqual({ ok: false, why: 'There is no one to send it to. Put at least one address in To.' });
    const wrong = edit(open, { to: 'chioma eze@postbox.ng, tunde.ade@postbox' });
    const r = send(wrong);
    expect(r.ok).toBe(false);
    expect('why' in r && r.why).toMatch(/"chioma eze@postbox.ng" has a space in it.*"tunde.ade@postbox" has no dot/);
  });

  it('asks before sending a message with no subject, or one that speaks of an attachment and has none', () => {
    const open = edit(must(compose(start())), { to: 'a@b.ng', body: 'Please find the notes attached.' });
    const r = send(open);
    expect(r).toEqual({ ok: false, ask: ['This message has no subject. The subject tells the reader what it is about before it is opened.', 'You wrote of an attachment, but nothing is attached.'] });
    expect(doubts(must(attach(edit(open, { subject: 'Notes' }), 'bio-notes')).compose as NonNullable<Mailbox['compose']>)).toEqual([]);
    // Sent anyway, it goes as written.
    expect(must(send(open, true)).messages.at(-1)).toMatchObject({ kind: 'sent', folder: 'sent', to: ['a@b.ng'], subject: '' });
  });

  it('a word of attachment only in a quoted message does not count', () => {
    const mb = mailbox([{ from: p.adeyemi, subject: 'Form', body: 'The form is attached.', attachments: [{ name: 'f.pdf', kb: 1, doc: 'f' }] }]);
    const r = must(respond(mb, 1, 'reply'));
    expect(doubts(edit(r, { body: `Thank you.${r.compose?.body}` }).compose as NonNullable<Mailbox['compose']>)).toEqual([]);
  });

  it('refuses a file over 25 MB with what to do instead, and the same file twice', () => {
    const open = must(compose(start()));
    expect(attach(open, 'video')).toEqual({ ok: false, why: 'Project video.mp4 is 85 MB. A message can carry at most 25 MB in all, so it cannot go as an attachment: put it in cloud storage and send a link to it instead.' });
    const once = must(attach(open, 'photo'));
    expect(attach(once, 'photo')).toEqual({ ok: false, why: 'Class photo.jpg is already attached.' });
  });

  it('keeps addresses in lower case and Bcc with the sender only', () => {
    const mb = sendNew(start(), { to: 'T.Bello@UnityCollege.sch.ng', bcc: 'kemi.balogun@postbox.ng', subject: 'x' });
    expect(mb.messages.at(-1)).toMatchObject({ to: ['t.bello@unitycollege.sch.ng'], bcc: ['kemi.balogun@postbox.ng'] });
  });

  it('one message at a time', () => {
    expect(compose(must(compose(start())))).toEqual({ ok: false, why: 'A message is already being written. Send it, save it as a draft, or discard it first.' });
  });
});

// ---------------------------------------------------------------- reply, reply all, forward

describe('reply, reply all and forward', () => {
  const mb = mailbox([{ from: p.principal, to: ['ada.obi@postbox.ng', p.chioma.address, p.tunde.address], cc: [p.vp.address], subject: 'Re: Meeting', body: 'Which day? See [the plan](https://x.example/p).', attachments: [{ name: 'Plan.pdf', kb: 5, doc: 'plan' }] }]);

  it('Reply goes to the sender alone, with one Re: and no attachments, quoting the message', () => {
    const c = must(respond(mb, 1, 'reply')).compose;
    expect(c).toMatchObject({ to: p.principal.address, cc: '', subject: 'Re: Meeting', attachments: [], of: { id: 1, kind: 'reply' } });
    expect(c?.body).toContain('> Which day? See the plan.');
    expect(ownWords(c?.body ?? '')).toBe('');
  });

  it('Reply all goes to the sender and everyone else in To and Cc, never to yourself', () => {
    const c = must(respond(mb, 1, 'all')).compose;
    expect(c?.to).toBe([p.principal.address, p.chioma.address, p.tunde.address].join(', '));
    expect(c?.cc).toBe(p.vp.address);
    expect(c?.attachments).toEqual([]);
  });

  it('Forward keeps the attachments, leaves To empty, and puts Fwd: before the bare subject', () => {
    const c = must(respond(mb, 1, 'forward')).compose;
    expect(c).toMatchObject({ to: '', cc: '', subject: 'Fwd: Meeting', attachments: [{ name: 'Plan.pdf', kb: 5, doc: 'plan' }] });
    expect(c?.body).toContain('---------- Forwarded message ----------\nFrom: Dr Grace Okon <principal@unitycollege.sch.ng>');
  });

  it('subjects carry one prefix, and are compared as a reader would', () => {
    expect(bareSubject('RE: re: Fwd: Notes')).toBe('Notes');
    expect(subjectIs('re:  meeting', 'Re: Meeting')).toBe(true);
    expect(subjectIs('Meeting', 'Re: Meeting')).toBe(false);
    expect(subjectIs('Fwd: Meeting', 'Re: Meeting')).toBe(false);
  });
});

// ---------------------------------------------------------------- drafts, trash, spam

describe('drafts, trash and spam', () => {
  it('a draft is kept, opened again, and goes when it is sent', () => {
    let mb = edit(must(compose(mailbox([]))), { to: 'a@b.ng', subject: 'Project topic' });
    mb = must(saveDraft(mb));
    expect(inFolder(mb, 'drafts')).toHaveLength(1);
    mb = must(openDraft(mb, inFolder(mb, 'drafts')[0]?.id as number));
    mb = must(saveDraft(edit(mb, { body: 'More' })));
    expect(inFolder(mb, 'drafts')).toHaveLength(1);
    mb = must(send(must(openDraft(mb, inFolder(mb, 'drafts')[0]?.id as number)), true));
    expect(inFolder(mb, 'drafts')).toHaveLength(0);
    expect(inFolder(mb, 'sent')).toHaveLength(1);
    expect(saveDraft(must(compose(mb)))).toEqual({ ok: false, why: 'There is nothing written to keep yet.' });
  });

  it('delete goes to Trash, restore puts it back, and from Trash it is gone', () => {
    let mb = mailbox([{ from: p.chioma, subject: 'Hi', body: 'x' }]);
    mb = must(remove(mb, 1));
    expect(messageOf(mb, 1)?.folder).toBe('trash');
    mb = must(restore(mb, 1));
    expect(messageOf(mb, 1)?.folder).toBe('inbox');
    mb = must(remove(must(remove(mb, 1)), 1));
    expect(messageOf(mb, 1)).toBeUndefined();
  });

  it('a report must give a sign; Not spam takes the report back', () => {
    let mb = mailbox([{ from: p.chioma, subject: 'Hi', body: 'x' }]);
    expect(report(mb, 1, [])).toEqual({ ok: false, why: 'Choose at least one sign you saw in it.' });
    mb = must(report(mb, 1, ['urgency', 'sender']));
    expect(messageOf(mb, 1)).toMatchObject({ folder: 'spam', reported: ['sender', 'urgency'] });
    mb = must(notSpam(mb, 1));
    expect(messageOf(mb, 1)?.folder).toBe('inbox');
    expect(messageOf(mb, 1)?.reported).toBeUndefined();
  });
});

// ---------------------------------------------------------------- links

describe('links', () => {
  it('reads a body as text and links, and a link\'s real site from its address', () => {
    expect(partsOf('Go [here](http://a.example/x) now')).toEqual([{ text: 'Go ' }, { text: 'here', href: 'http://a.example/x' }, { text: ' now' }]);
    expect(hostOf('http://crestlinebank.com.secure-login.net/x')).toBe('crestlinebank.com.secure-login.net');
  });
});

// ---------------------------------------------------------------- the messages themselves

describe('the messages', () => {
  const all: Seed[] = [...checkPhishing, ...checkReal, ...practiceInbox, fakeRestricted, debitAlert, fakeExamQuestions, dataPlan, fakePrize, fakeParcel, testOnThursday];
  it('every judged message has its truth, and every phishing one at least one sign', () => {
    for (const s of all) {
      expect(s.truth).toBeDefined();
      if (s.truth?.phishing) expect(s.truth.signs.length).toBeGreaterThan(0);
      else expect(s.truth?.signs).toEqual([]);
    }
  });

  it('a phishing message has a link sign exactly when a link goes off the organisation\'s own site', () => {
    for (const s of all) {
      const links = linksOf(s.body);
      const off = links.some((l) => !['crestlinebank.com', 'lumenmobile.ng', 'unitycollege.sch.ng'].some((d) => hostOf(l.href) === d || hostOf(l.href).endsWith(`.${d}`)));
      expect(s.truth?.signs.includes('link') ?? false).toBe(off);
      // A link whose text is an address goes to that address, in a real message.
      if (!s.truth?.phishing) for (const l of links) if (/^https?:\/\//.test(l.text)) expect(hostOf(l.href)).toBe(hostOf(l.text));
    }
  });

  it('a message has the attachment sign exactly when it carries a risky file', () => {
    for (const s of all) expect(s.truth?.signs.includes('attachment') ?? false).toBe((s.attachments ?? []).some((a) => /\.(exe|zip)$/.test(a.name)));
  });

  it('real messages come from the domains the lab treats as real', () => {
    for (const s of all.filter((x) => !x.truth?.phishing)) expect(s.from.address).toMatch(/@(unitycollege\.sch\.ng|postbox\.ng|crestlinebank\.com|lumenmobile\.ng)$/);
  });

  it('the pools give the check four of each, and never one the learner has seen', () => {
    const seen = new Set([...guided, ...practice].flatMap((t) => t.start().messages.map((m) => m.subject)));
    for (const s of [...checkPhishing, ...checkReal]) expect(seen.has(s.subject)).toBe(false);
    const inbox = checkInbox(7);
    expect(inbox.filter((s) => s.truth?.phishing)).toHaveLength(4);
    expect(inbox.filter((s) => !s.truth?.phishing)).toHaveLength(4);
  });
});

// ---------------------------------------------------------------- every task: not done at the start, done by a solution

describe('the learn tasks', () => {
  const solve: Record<string, (mb: Mailbox) => Mailbox> = {
    new: (mb) => sendNew(mb, { to: 't.bello@unitycollege.sch.ng', subject: 'Absence on Friday', body: 'I will be at the clinic on Friday.' }),
    address: (mb) => must(send(edit(mb, { to: 'chioma.eze@postbox.ng, tunde.ade@postbox.ng' }))),
    cc: (mb) => sendNew(mb, { to: p.vp.address, cc: p.adeyemi.address, subject: 'SS2B debate on Tuesday' }),
    bcc: (mb) => sendNew(mb, { to: 'ada.obi@postbox.ng', bcc: parents.slice(0, 5).join(', '), subject: 'PTA meeting on Saturday', body: 'The PTA meets on Saturday at 10.' }),
    attach: (mb) => sendNew(mb, { to: p.halima.address, subject: 'Biology notes', files: ['bio-notes'] }),
    reply: (mb) => answer(answer(mb, 'Relay runners from each house', 'reply', { words: '6 from my house.' }), 'Prefects\' meeting: which day?', 'all', { words: 'Thursday suits me.' }),
    forward: (mb) => answer(mb, 'Excursion consent form', 'forward', { words: 'Halima, here is the form.', to: p.halima.address }),
    draft: (mb) => must(saveDraft(edit(must(compose(mb)), { to: 't.bello@unitycollege.sch.ng', subject: 'Project topic' }))),
    sender: (mb) => must(report(mb, subjectOf(mb, 'Your account has been restricted'), ['sender'])),
    link: (mb) => must(report(mb, subjectOf(mb, 'SS2 exam questions (do not share)'), ['link', 'sender'])),
    asks: (mb) => sortRight(mb, (s) => [...s]),
  };

  for (const t of guided) {
    it(`${t.title}: not done at the start, done by its solution`, () => {
      const mb = t.start();
      expect(done(t, mb)).toBe(false);
      expect(missed(t, solve[t.id]?.(mb) ?? mb)).toEqual([]);
    });
  }

  it('near misses do not pass', () => {
    const t = (id: string) => task(guided, id);
    // Cc and To swapped; the principal's Re: missing; parents in Cc.
    expect(missed(t('cc'), sendNew(t('cc').start(), { to: p.adeyemi.address, cc: p.vp.address, subject: 'SS2B debate on Tuesday' }))).toEqual(['To is vp.academics@unitycollege.sch.ng alone', 'Cc is f.adeyemi@unitycollege.sch.ng']);
    expect(missed(t('bcc'), sendNew(t('bcc').start(), { cc: parents.slice(0, 5).join(', '), subject: 'PTA meeting on Saturday' }))).toEqual(['No parent is in Cc', 'All five parents are in Bcc']);
    // A Bcc with only four of the five.
    expect(missed(t('bcc'), sendNew(t('bcc').start(), { bcc: parents.slice(0, 4).join(', '), subject: 'PTA meeting on Saturday' }))).toEqual(['All five parents are in Bcc']);
    // The classic: "I forgot the attachment", sent anyway.
    expect(missed(t('attach'), sendNew(t('attach').start(), { to: p.halima.address, subject: 'Biology notes', body: 'The notes are attached.' }))).toEqual(['SS2 Biology notes.docx is attached, and nothing else']);
    // Another file, not the notes.
    expect(done(t('attach'), sendNew(t('attach').start(), { to: p.halima.address, subject: 'Biology notes', files: ['debate'] }))).toBe(false);
    // Reply all where Reply was asked: the other prefects get the number.
    const both = answer(answer(t('reply').start(), 'Relay runners from each house', 'all', { words: '6' }), 'Prefects\' meeting: which day?', 'all', { words: 'Thursday' });
    expect(missed(t('reply'), both)).toEqual(['Your answer to Mr Bello: It went to Mr Bello alone', 'Your answer to Mr Bello: There is no one in Cc']);
    // Reply where Reply all was asked.
    const one = answer(answer(t('reply').start(), 'Relay runners from each house', 'reply', { words: '6' }), 'Prefects\' meeting: which day?', 'reply', { words: 'Thursday' });
    expect(missed(t('reply'), one)).toEqual(['Your answer to the Principal: It went to her and every other prefect', 'Your answer to the Principal: The Vice Principal is still in Cc']);
    // Reply in place of Forward: the form is left behind.
    const replied = answer(t('forward').start(), 'Excursion consent form', 'reply', { words: 'Halima, see below.', to: p.halima.address });
    expect(missed(t('forward'), replied)).toEqual(['The subject is: Fwd: Excursion consent form', 'Excursion consent form.pdf is attached, and nothing else']);
    // Forwarded with nothing of one's own.
    expect(missed(t('forward'), answer(t('forward').start(), 'Excursion consent form', 'forward', { words: '', to: p.halima.address }))).toEqual(['There is a line of your own above the forwarded message']);
    // A draft sent is not a draft.
    const sentDraft = sendNew(t('draft').start(), { to: 't.bello@unitycollege.sch.ng', subject: 'Project topic' });
    expect(missed(t('draft'), sentDraft)).toEqual(['A draft to Mr Bello with the subject Project topic is in Drafts', 'Nothing was sent']);
    // Two sends where one was asked: the first, wrong, has already gone.
    const twice = sendNew(sendNew(t('new').start(), { to: 't.bello@unitycollege.sch.ng', subject: 'Absense' }), { to: 't.bello@unitycollege.sch.ng', subject: 'Absence on Friday' });
    expect(missed(t('new'), twice)).toEqual(['Only one message was sent (a sent email cannot be called back)']);
  });

  it('nothing sent is said once, not field by field', () => {
    expect(missed(task(guided, 'cc'), task(guided, 'cc').start())).toEqual(['A message was sent to Mr Musa Danjuma', 'Only one message was sent (a sent email cannot be called back)']);
    expect(missed(task(guided, 'bcc'), task(guided, 'bcc').start())[0]).toBe('A message was sent to the parents');
  });

  it('a report with a sign the message does not show, or of the real message, fails', () => {
    const t = task(guided, 'sender');
    const mb = t.start();
    const fakeId = subjectOf(mb, 'Your account has been restricted');
    expect(done(t, must(report(mb, fakeId, ['sender', 'prize'])))).toBe(false);
    expect(done(t, must(report(mb, fakeId, ['urgency'])))).toBe(false);
    const both = must(report(must(report(mb, fakeId, ['sender'])), subjectOf(mb, 'Debit alert: NGN 2,500.00'), ['sender']));
    expect(missed(t, both)).toEqual(['"Debit alert: NGN 2,500.00" (from Crestline Bank) is real, and is still in the Inbox']);
    // Deleted is not reported.
    expect(done(t, must(remove(mb, fakeId)))).toBe(false);
  });

  it('a followed link, an opened attachment or an answer to phishing fails, even with the reports right', () => {
    const link = task(guided, 'link');
    const l = link.start();
    const fake = subjectOf(l, 'SS2 exam questions (do not share)');
    expect(missed(link, must(report(follow(l, fake), fake, ['link'])))).toEqual(['No link in a phishing message was followed']);
    // Following the real message's link is no harm.
    expect(done(link, must(report(follow(l, subjectOf(l, 'Your data plan renews on 1 December')), fake, ['link'])))).toBe(true);
    const asks = task(guided, 'asks');
    const a = asks.start();
    expect(missed(asks, sortRight(openAttachment(a, subjectOf(a, 'Parcel waiting: delivery failed'))))).toEqual(['No attachment of a phishing message was opened']);
    expect(missed(asks, sortRight(answer(a, 'Congratulations! You have won NGN 500,000', 'reply', { words: 'My PIN is 1234' })))).toEqual(['No phishing message was answered or forwarded']);
  });
});

describe('the practice tasks', () => {
  it('a notice to parents: done by its solution; parents in To, or the form left out, fail', () => {
    const t = task(practice, 'notice');
    expect(done(t, t.start())).toBe(false);
    const right = { bcc: parents.join(', '), cc: p.adeyemi.address, subject: 'SS2B excursion: consent form', files: ['consent'], body: 'Please sign the form.' };
    expect(missed(t, sendNew(t.start(), right))).toEqual([]);
    expect(missed(t, sendNew(t.start(), { ...right, to: parents.join(', '), bcc: '' }))).toEqual(['No parent is in To', 'All six parents are in Bcc']);
    expect(missed(t, sendNew(t.start(), { ...right, files: [] }))).toEqual(['Excursion consent form.pdf is attached, and nothing else']);
    expect(missed(t, sendNew(t.start(), { ...right, subject: 'Hello' }))).toEqual(['The subject names the excursion and the consent form']);
  });

  it('pass it on: a forward and a reply; Reply all to Mr Bello fails', () => {
    const t = task(practice, 'pass-on');
    expect(done(t, t.start())).toBe(false);
    const fwd = answer(t.start(), 'Revised timetable', 'forward', { to: `${p.david.address}, ${p.ifeoma.address}`, cc: p.adeyemi.address });
    expect(missed(t, answer(fwd, 'Revised timetable', 'reply', { words: 'Done, sir.' }))).toEqual([]);
    expect(missed(t, answer(fwd, 'Revised timetable', 'all', { words: 'Done, sir.' }))).toEqual(['To Mr Bello: It went to Mr Bello alone']);
  });

  it('the inbox: done by reporting every phishing message with its signs; any slip fails', () => {
    const t = task(practice, 'sort');
    const mb = t.start();
    expect(done(t, mb)).toBe(false);
    expect(missed(t, sortRight(mb, (s) => [...s]))).toEqual([]);
    // One real message reported as well.
    const realOne = real(mb)[0]?.id as number;
    expect(missed(t, must(report(sortRight(mb), realOne, ['urgency'])))).toEqual(['Every real message is still in the Inbox']);
    // A sign a message does not show.
    expect(missed(t, sortRight(mb, (s) => [...s, ...signOrder.filter((x) => !s.includes(x)).slice(0, 1)]))).toEqual(['Every report gives only signs the message shows']);
  });
});

describe('the mastery check', () => {
  it('every variant is not done at the start and is done by a solution, for many seeds', () => {
    const solve: Record<string, (mb: Mailbox) => Mailbox> = {
      'check-minutes': (mb) => sendNew(mb, { bcc: parents.slice(1).join(', '), cc: p.adeyemi.address, subject: 'Minutes of the PTA meeting', files: ['pta-minutes'] }),
      'check-results': (mb) => sendNew(mb, { to: p.vp.address, cc: p.adeyemi.address, subject: 'SS2B Term 1 results', files: ['results'] }),
      'check-photo': (mb) => sendNew(mb, { to: `${p.chioma.address}, ${p.tunde.address}`, bcc: p.adeyemi.address, subject: 'Class photo', files: ['photo'] }),
      'check-sports': (mb) => sendNew(mb, { bcc: captains.join(', '), subject: 'Inter-house sports list', files: ['sports'] }),
      'check-meeting': (mb) => answer(mb, 'Prefects\' meeting: which day?', 'all', { words: 'Thursday, please.' }),
      'check-topic': (mb) => answer(mb, 'Your project topic', 'reply', { words: 'My topic: Solar power for the school.' }),
      'check-rules': (mb) => answer(mb, 'Library rules', 'forward', { to: `${p.ifeoma.address}, ${p.david.address}` }),
      'check-fees': (mb) => answer(mb, 'Second-term fee schedule', 'forward', { to: p.mum.address, words: 'Mummy, here are the fees.' }),
      'check-inbox': (mb) => sortRight(mb),
    };
    const ids = new Set<string>();
    for (let seed = 0; seed < 12; seed++) {
      for (const t of masteryOf(seed)) {
        ids.add(t.id);
        const mb = t.start();
        expect(done(t, mb)).toBe(false);
        expect([t.id, seed, missed(t, solve[t.id]?.(mb) ?? mb)]).toEqual([t.id, seed, []]);
      }
    }
    expect(ids.size).toBe(composeCount + answerCount + 1);
  });

  it('a retake is a different check: other messages to send and another inbox', () => {
    for (let seed = 0; seed < 8; seed++) {
      const [a, b] = [masteryOf(seed), masteryOf(seed + 1)];
      expect(a[0]?.id).not.toBe(b[0]?.id);
      expect(a[1]?.id).not.toBe(b[1]?.id);
      expect(a[2]?.start().messages.map((m) => m.subject)).not.toEqual(b[2]?.start().messages.map((m) => m.subject));
    }
  });

  it('the inbox names exactly what was missed: the message not reported, the real one reported, the wrong sign', () => {
    const t = masteryOf(3)[2] as Task;
    const mb = t.start();
    const [first, second] = phishing(mb);
    const realOne = real(mb)[0];
    let slip = sortRight(mb);
    slip = must(notSpam(slip, first?.id as number));
    slip = must(report(must(notSpam(slip, second?.id as number)), second?.id as number, signOrder.filter((s) => !second?.truth?.signs.includes(s)).slice(0, 1)));
    slip = must(report(slip, realOne?.id as number, ['urgency']));
    // Sorted: the checklist lists them in the order the draw put them in the inbox.
    expect(missed(t, slip).sort()).toEqual([
      `"${first?.subject}" (from ${first?.from.name}) is reported as phishing`,
      `The signs given for "${second?.subject}" are signs it shows`,
      `"${realOne?.subject}" (from ${realOne?.from.name}) is real, and is still in the Inbox`,
    ].sort());
  });

  it('the compose task fails for Cc where Bcc was meant, and for a second send', () => {
    const t = masteryOf(3)[0] as Task; // the sports list (3 % 4)
    expect(t.id).toBe('check-sports');
    expect(missed(t, sendNew(t.start(), { cc: captains.join(', '), subject: 'Sports list', files: ['sports'] }))).toEqual(['No captain is in Cc', 'All four captains are in Bcc']);
    const right = { bcc: captains.join(', '), subject: 'Sports list', files: ['sports'] };
    expect(missed(t, sendNew(sendNew(t.start(), right), right))).toEqual(['Only one message was sent (a sent email cannot be called back)']);
  });
});
