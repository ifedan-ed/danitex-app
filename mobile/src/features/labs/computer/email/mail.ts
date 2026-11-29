// Copied from web/src/complabs/email/mail.ts; keep the two in step.
// The email lab's mail program, apart from React: folders (Inbox, Sent,
// Drafts, Spam, Trash), messages with their headers, body and attachments,
// and the one message being written. It behaves as webmail does (Gmail,
// Outlook on the web), since that is what a learner will meet:
//
// - Reply goes to the sender alone; Reply all to the sender and everyone
//   else in To and Cc (never to anyone in Bcc, whom no one else could see).
//   Both add "Re:" and leave the attachments behind. Forward adds "Fwd:",
//   keeps the attachments and leaves To empty.
// - A message with an address that is not an address is refused, with what
//   is wrong with it. One with no subject, or that says "attached" with
//   nothing attached, is held back with a question, as Gmail does.
// - Report phishing moves a message to Spam with the signs the learner saw;
//   Not spam puts it back. Delete moves it to Trash; from Trash it is gone.
// - Following a link or opening an attachment is remembered, because that
//   is the harm phishing is after: the lab marks it.
//
// Every operation takes a mailbox and returns a new one or the reason it
// cannot be done, in the words the learner is shown. Nothing here, and
// nothing in the lab, goes over a network: a link "followed" is only noted.

export type FolderId = 'inbox' | 'sent' | 'drafts' | 'spam' | 'trash';
export const folders: readonly { id: FolderId; name: string }[] = [
  { id: 'inbox', name: 'Inbox' }, { id: 'sent', name: 'Sent' }, { id: 'drafts', name: 'Drafts' }, { id: 'spam', name: 'Spam' }, { id: 'trash', name: 'Trash' },
];
export const folderName = (f: FolderId) => folders.find((x) => x.id === f)?.name ?? f;

export interface Person { name: string; address: string }

// A file as it travels with a message. `doc` says which document it is
// whatever it is called (as in the files lab), so a task can ask for "the
// biology notes" and another file renamed to match does not pass.
export interface Attachment { name: string; kb: number; doc: string }

// A file on the learner's computer, in one of the files lab's places.
export type Place = 'Desktop' | 'Documents' | 'Downloads' | 'Pictures';
export interface DiskFile extends Attachment { place: Place }

// The signs of phishing a learner can point to. Each is one a careful
// reader can see in the message itself, never a guess about the sender.
export type Sign = 'sender' | 'link' | 'urgency' | 'asks' | 'attachment' | 'prize';
export const signOrder: readonly Sign[] = ['sender', 'link', 'urgency', 'asks', 'attachment', 'prize'];
export const signs: Record<Sign, { name: string; says: string }> = {
  sender: { name: 'The sender\'s real address', says: 'The address after the name is not the organisation\'s own: a free mail address, or a domain spelt nearly like the real one.' },
  link: { name: 'Where a link really goes', says: 'A link\'s real destination, seen by pointing at it, is not the organisation\'s own site, or not what its text says.' },
  urgency: { name: 'Hurry or a threat', says: 'Act now, today, within hours, or lose your account, your result or your money.' },
  asks: { name: 'Asks for secrets or money', says: 'It asks for a password, PIN, OTP, BVN, card details, or a payment.' },
  attachment: { name: 'A risky attachment', says: 'A program (.exe) or a .zip where a document was expected.' },
  prize: { name: 'Too good to be true', says: 'A prize you did not enter for, a gift, or an offer no honest sender makes.' },
};

// What a message that came in truly is. The lab marks the learner's
// verdict against it; it is never shown before the learner has judged.
export interface Truth {
  phishing: boolean;
  // For phishing: every sign the message shows. A report is right when it
  // names one or more of these and nothing else.
  signs: readonly Sign[];
  // Why, in a sentence or two, for the feedback in practice.
  why: string;
}

export interface Message {
  id: number;
  // Where it came from: received, sent by the learner, or a draft.
  kind: 'in' | 'sent' | 'draft';
  folder: FolderId;
  from: Person;
  to: readonly string[];
  cc: readonly string[];
  bcc: readonly string[];
  subject: string;
  // Paragraphs split by a blank line. A link is written [its text](where it goes).
  body: string;
  attachments: readonly Attachment[];
  date: string;
  read: boolean;
  truth?: Truth;
  // The signs given when it was reported as phishing (only while in Spam).
  reported?: readonly Sign[];
  // The folder it was in before Spam or Trash, to put it back.
  was?: FolderId;
  // What a sent message or draft answered or passed on.
  of?: { id: number; kind: Reply };
}

export type Reply = 'reply' | 'all' | 'forward';

// The message being written: the fields as typed.
export interface Compose {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  attachments: readonly Attachment[];
  of?: { id: number; kind: Reply };
  // The draft it was opened from, which sending or saving replaces.
  draft?: number;
}

export interface Mailbox {
  me: Person;
  messages: readonly Message[];
  compose: Compose | null;
  files: readonly DiskFile[];
  // Received messages whose link was followed, or whose attachment was opened.
  followed: readonly number[];
  opened: readonly number[];
  next: number;
}

export type Done = { ok: true; mb: Mailbox } | { ok: false; why: string };
const ok = (mb: Mailbox): Done => ({ ok: true, mb });
const no = (why: string): Done => ({ ok: false, why });

// The most a message may carry, as Gmail and Outlook allow.
export const LIMIT_KB = 25 * 1024;
export const sizeOf = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(kb >= 10240 ? 0 : 1)} MB` : `${kb} KB`);
export const extensionOf = (name: string) => { const i = name.lastIndexOf('.'); return i > 0 ? name.slice(i + 1).toLowerCase() : ''; };
// A program, or an archive that may hold one: what a phishing message attaches.
export const risky = (name: string) => ['exe', 'scr', 'bat', 'js', 'vbs', 'zip', 'rar', 'apk'].includes(extensionOf(name));

// ---------------------------------------------------------------- addresses

// What is wrong with an address, in the learner's words, or null if it is
// one. The rules are the ones a learner needs: name@domain, no spaces, one
// @, a dot in the domain, and only the characters addresses use.
export function addressProblem(a: string): string | null {
  const q = `"${a}"`;
  if (/\s/.test(a)) return `${q} has a space in it. An email address never has a space: use a dot instead, as in ada.obi@postbox.ng.`;
  const at = a.split('@').length - 1;
  if (at === 0) return `${q} has no @. An address is a user name, then @, then the domain, as in ada.obi@postbox.ng.`;
  if (at > 1) return `${q} has more than one @. An address has exactly one, between the user name and the domain.`;
  const [user = '', domain = ''] = a.split('@');
  if (user === '') return `${q} has nothing before the @. The user name comes first, as in ada.obi@postbox.ng.`;
  if (domain === '') return `${q} has nothing after the @. The domain comes after it, as in ada.obi@postbox.ng.`;
  const bad = /[^A-Za-z0-9._%+-]/.exec(user)?.[0] ?? /[^A-Za-z0-9.-]/.exec(domain)?.[0];
  if (bad) return `${q} has a character addresses cannot have: ${bad}. Use only letters, figures, dots, hyphens and underscores.`;
  if (!domain.includes('.')) return `The domain in ${q} has no dot. A domain ends in a dot and its kind or country, such as .com, .ng or .sch.ng.`;
  if (/^\.|\.$|\.\./.test(user) || /^[.-]|[.-]$|\.\./.test(domain)) return `${q} has a dot in the wrong place: never two together, and never at the start or end of either part.`;
  if (!/^[A-Za-z]{2,}$/.test(domain.split('.').pop() ?? '')) return `${q} does not end in a proper domain ending, such as .com or .ng.`;
  return null;
}

// A field as typed: addresses separated by commas or semicolons (Outlook
// uses ;). Empty pieces, from a comma left at the end, are ignored.
export const splitList = (text: string) => text.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
export const norm = (a: string) => a.trim().toLowerCase();

// ---------------------------------------------------------------- the body

export type Part = { text: string } | { text: string; href: string };
// A paragraph as text and links.
export function partsOf(paragraph: string): Part[] {
  const out: Part[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let m = re.exec(paragraph); m; m = re.exec(paragraph)) {
    if (m.index > last) out.push({ text: paragraph.slice(last, m.index) });
    out.push({ text: m[1] as string, href: m[2] as string });
    last = m.index + m[0].length;
  }
  if (last < paragraph.length) out.push({ text: paragraph.slice(last) });
  return out;
}
export const paragraphsOf = (body: string) => body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
// The body as it reads, links as their text (for quoting and searching).
export const plain = (body: string) => body.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1');
export function linksOf(body: string): { text: string; href: string }[] {
  return paragraphsOf(body).flatMap(partsOf).filter((p): p is { text: string; href: string } => 'href' in p);
}

// The host a link really goes to: what to read, from the right, to know
// whose site it is. "crestlinebank.com.secure-login.net" is secure-login.net's.
export function hostOf(href: string): string {
  const m = /^[a-z]+:\/\/([^/?#]+)/i.exec(href);
  return (m?.[1] ?? href).toLowerCase();
}

const QUOTE = /^On .+ wrote:$/m;
const FORWARDED = '---------- Forwarded message ----------';
// What the learner wrote above a quoted or forwarded message.
export function ownWords(body: string): string {
  const cut = [body.search(QUOTE), body.indexOf(FORWARDED)].filter((i) => i >= 0);
  return (cut.length ? body.slice(0, Math.min(...cut)) : body).trim();
}

// "Re: Re: Re:" is not written: a subject carries one prefix.
const RE = /^\s*(re|fwd?)\s*:\s*/i;
export function bareSubject(s: string): string {
  let t = s;
  while (RE.test(t)) t = t.replace(RE, '');
  return t.trim();
}
export function prefixOf(s: string): 'Re' | 'Fwd' | null {
  const m = RE.exec(s);
  if (!m) return null;
  return (m[1] as string).toLowerCase() === 're' ? 'Re' : 'Fwd';
}

// ---------------------------------------------------------------- building

export interface Seed {
  from: Person;
  to?: readonly string[];
  cc?: readonly string[];
  subject: string;
  body: string;
  // When it came; by default from DATES, the newest first.
  date?: string;
  attachments?: readonly Attachment[];
  truth?: Truth;
  read?: boolean;
}

export const ME: Person = { name: 'Ada Obi', address: 'ada.obi@postbox.ng' };

// The files on the learner's computer, in the places the files lab has.
export const FILES: readonly DiskFile[] = [
  { place: 'Desktop', name: 'Project video.mp4', kb: 87_040, doc: 'video' },
  { place: 'Desktop', name: 'Library rules.pdf', kb: 96, doc: 'rules' },
  { place: 'Documents', name: 'SS2 Biology notes.docx', kb: 48, doc: 'bio-notes' },
  { place: 'Documents', name: 'Excursion consent form.pdf', kb: 212, doc: 'consent' },
  { place: 'Documents', name: 'PTA meeting minutes.docx', kb: 31, doc: 'pta-minutes' },
  { place: 'Documents', name: 'Term 1 results.xlsx', kb: 36, doc: 'results' },
  { place: 'Documents', name: 'Inter-house sports list.pdf', kb: 130, doc: 'sports' },
  { place: 'Documents', name: 'Debate club minutes.docx', kb: 22, doc: 'debate' },
  { place: 'Downloads', name: 'WAEC timetable.pdf', kb: 540, doc: 'timetable' },
  { place: 'Pictures', name: 'Class photo.jpg', kb: 2_380, doc: 'photo' },
  { place: 'Pictures', name: 'Science fair.jpg', kb: 1_960, doc: 'fair' },
];
export const fileOf = (doc: string) => FILES.find((f) => f.doc === doc) as DiskFile;
// One of those files as it travels with a message.
export const attachmentOf = (doc: string): Attachment => { const f = fileOf(doc); return { name: f.name, kb: f.kb, doc: f.doc }; };

// When the messages of an inbox came, the newest first.
export const DATES = ['Today, 09:12', 'Today, 07:45', 'Yesterday, 19:30', 'Yesterday, 16:05', 'Yesterday, 11:48', '10 Nov, 18:22', '10 Nov, 08:03', '9 Nov, 14:02', '9 Nov, 10:15', '8 Nov, 17:40'];

// A mailbox with these messages in the Inbox, the first the newest. Ids
// count up with time, so the newest has the highest and lists put it first.
export function mailbox(inbox: readonly Seed[], more: { compose?: Compose | null } = {}): Mailbox {
  const messages: Message[] = inbox.map((s, i) => ({
    id: inbox.length - i, kind: 'in', folder: 'inbox', from: s.from, to: s.to ?? [ME.address], cc: s.cc ?? [], bcc: [], subject: s.subject, body: s.body,
    attachments: s.attachments ?? [], date: s.date ?? DATES[i] ?? 'Earlier', read: s.read ?? false, ...(s.truth ? { truth: s.truth } : {}),
  }));
  return { me: ME, messages, compose: more.compose ?? null, files: FILES, followed: [], opened: [], next: inbox.length + 1 };
}

export const blank = (more: Partial<Compose> = {}): Compose => ({ to: '', cc: '', bcc: '', subject: '', body: '', attachments: [], ...more });

const update = (mb: Mailbox, id: number, patch: Partial<Message>): Mailbox => ({ ...mb, messages: mb.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
export const messageOf = (mb: Mailbox, id: number) => mb.messages.find((m) => m.id === id);
export const inFolder = (mb: Mailbox, f: FolderId) => mb.messages.filter((m) => m.folder === f).sort((a, b) => b.id - a.id);
export const unread = (mb: Mailbox, f: FolderId) => inFolder(mb, f).filter((m) => !m.read).length;

// ---------------------------------------------------------------- writing

const busy = 'A message is already being written. Send it, save it as a draft, or discard it first.';

export function compose(mb: Mailbox): Done {
  if (mb.compose) return no(busy);
  return ok({ ...mb, compose: blank() });
}

// Reply, Reply all or Forward, from a message in any folder.
export function respond(mb: Mailbox, id: number, kind: Reply): Done {
  if (mb.compose) return no(busy);
  const m = messageOf(mb, id);
  if (!m) return no('That message is not there.');
  if (m.kind === 'draft') return no('A draft has not been sent: open it and finish it instead.');
  const me = norm(mb.me.address);
  const subject = bareSubject(m.subject);
  if (kind === 'forward') {
    const head = [FORWARDED, `From: ${m.from.name} <${m.from.address}>`, `Date: ${m.date}`, `Subject: ${m.subject}`, `To: ${m.to.join(', ')}`, ...(m.cc.length ? [`Cc: ${m.cc.join(', ')}`] : [])];
    return ok({ ...mb, compose: blank({ subject: `Fwd: ${subject}`, body: `\n\n${head.join('\n')}\n\n${plain(m.body)}`, attachments: m.attachments, of: { id, kind } }) });
  }
  // Answering a message the learner sent goes back to its recipients.
  const sender = m.kind === 'sent' ? m.to : [m.from.address];
  const unique = (xs: readonly string[]) => [...new Map(xs.filter((x) => norm(x) !== me).map((x) => [norm(x), x])).values()];
  const to = kind === 'all' ? unique([...sender, ...m.to]) : unique(sender);
  const cc = kind === 'all' ? unique(m.cc).filter((x) => !to.some((t) => norm(t) === norm(x))) : [];
  const quote = plain(m.body).split('\n').map((l) => `> ${l}`).join('\n');
  return ok({ ...mb, compose: blank({ to: to.join(', '), cc: cc.join(', '), subject: `Re: ${subject}`, body: `\n\nOn ${m.date}, ${m.from.name} <${m.from.address}> wrote:\n${quote}`, of: { id, kind } }) });
}

export function edit(mb: Mailbox, patch: Partial<Pick<Compose, 'to' | 'cc' | 'bcc' | 'subject' | 'body'>>): Mailbox {
  return mb.compose ? { ...mb, compose: { ...mb.compose, ...patch } } : mb;
}

export function attach(mb: Mailbox, doc: string): Done {
  const c = mb.compose;
  const f = mb.files.find((x) => x.doc === doc);
  if (!c) return no('Attach is for a message being written: start one first.');
  if (!f) return no('That file is not on this computer.');
  if (c.attachments.some((a) => a.doc === doc)) return no(`${f.name} is already attached.`);
  const total = c.attachments.reduce((s, a) => s + a.kb, 0) + f.kb;
  if (total > LIMIT_KB) {
    return no(`${f.name} is ${sizeOf(f.kb)}. A message can carry at most 25 MB in all, so it cannot go as an attachment: put it in cloud storage and send a link to it instead.`);
  }
  return ok({ ...mb, compose: { ...c, attachments: [...c.attachments, { name: f.name, kb: f.kb, doc: f.doc }] } });
}

export function detach(mb: Mailbox, doc: string): Mailbox {
  return mb.compose ? { ...mb, compose: { ...mb.compose, attachments: mb.compose.attachments.filter((a) => a.doc !== doc) } } : mb;
}

// Every problem with the addresses as typed, or none.
export function addressProblems(c: Compose): string[] {
  return [c.to, c.cc, c.bcc].flatMap(splitList).map(addressProblem).filter((p): p is string => p !== null);
}

// What a careful mail program asks before sending: a message with no
// subject, or one that speaks of an attachment and has none.
export function doubts(c: Compose): string[] {
  const out: string[] = [];
  if (c.subject.trim() === '') out.push('This message has no subject. The subject tells the reader what it is about before it is opened.');
  if (c.attachments.length === 0 && /\b(attach(ed|ment|ments|ing)?|enclosed)\b/i.test(ownWords(c.body))) {
    out.push('You wrote of an attachment, but nothing is attached.');
  }
  return out;
}

export type Sent = Done | { ok: false; ask: string[] };

// Send the message being written. Refused for no recipient or a wrong
// address; held back with the doubts above unless `anyway`.
export function send(mb: Mailbox, anyway = false): Sent {
  const c = mb.compose;
  if (!c) return no('There is no message being written.');
  const to = splitList(c.to);
  const cc = splitList(c.cc);
  const bcc = splitList(c.bcc);
  if (to.length + cc.length + bcc.length === 0) return no('There is no one to send it to. Put at least one address in To.');
  const problems = addressProblems(c);
  if (problems.length) return no(problems.join(' '));
  const ask = doubts(c);
  if (ask.length && !anyway) return { ok: false, ask };
  const message: Message = {
    id: mb.next, kind: 'sent', folder: 'sent', from: mb.me, to: to.map(norm), cc: cc.map(norm), bcc: bcc.map(norm), subject: c.subject.trim(), body: c.body,
    attachments: c.attachments, date: 'Just now', read: true, ...(c.of ? { of: c.of } : {}),
  };
  const kept = mb.messages.filter((m) => m.id !== c.draft);
  return ok({ ...mb, messages: [...kept, message], compose: null, next: mb.next + 1 });
}

// Keep what is written in Drafts, to be finished later. The addresses are
// kept as typed: a draft may be unfinished.
export function saveDraft(mb: Mailbox): Done {
  const c = mb.compose;
  if (!c) return no('There is no message being written.');
  if ([c.to, c.cc, c.bcc, c.subject, ownWords(c.body)].every((s) => s.trim() === '') && c.attachments.length === 0) return no('There is nothing written to keep yet.');
  const id = c.draft ?? mb.next;
  const draft: Message = {
    id, kind: 'draft', folder: 'drafts', from: mb.me, to: splitList(c.to), cc: splitList(c.cc), bcc: splitList(c.bcc), subject: c.subject, body: c.body,
    attachments: c.attachments, date: 'Draft', read: true, ...(c.of ? { of: c.of } : {}),
  };
  const messages = c.draft !== undefined ? mb.messages.map((m) => (m.id === id ? draft : m)) : [...mb.messages, draft];
  return ok({ ...mb, messages, compose: null, next: c.draft !== undefined ? mb.next : mb.next + 1 });
}

export function openDraft(mb: Mailbox, id: number): Done {
  if (mb.compose) return no(busy);
  const m = messageOf(mb, id);
  if (!m || m.kind !== 'draft' || m.folder !== 'drafts') return no('That is not a draft.');
  return ok({ ...mb, compose: { to: m.to.join(', '), cc: m.cc.join(', '), bcc: m.bcc.join(', '), subject: m.subject, body: m.body, attachments: m.attachments, draft: id, ...(m.of ? { of: m.of } : {}) } });
}

// Close the message being written. What was saved as a draft stays.
export const discard = (mb: Mailbox): Mailbox => ({ ...mb, compose: null });

// ---------------------------------------------------------------- reading

export const markRead = (mb: Mailbox, id: number): Mailbox => (messageOf(mb, id)?.read ? mb : update(mb, id, { read: true }));

// Delete: to Trash; from Trash, gone for good (the screen asks first).
export function remove(mb: Mailbox, id: number): Done {
  const m = messageOf(mb, id);
  if (!m) return no('That message is not there.');
  if (m.folder === 'trash') return ok({ ...mb, messages: mb.messages.filter((x) => x.id !== id) });
  const { reported: _r, ...rest } = m;
  return ok({ ...mb, messages: mb.messages.map((x) => (x.id === id ? { ...rest, folder: 'trash', was: m.folder } : x)) });
}

export function restore(mb: Mailbox, id: number): Done {
  const m = messageOf(mb, id);
  if (!m || m.folder !== 'trash') return no('Only a message in Trash can be restored.');
  return ok(update(mb, id, { folder: m.was ?? 'inbox' }));
}

// Report phishing: to Spam, with the signs seen. A report names at least
// one sign, so that the learner says why, as the lab marks it.
export function report(mb: Mailbox, id: number, seen: readonly Sign[]): Done {
  const m = messageOf(mb, id);
  if (!m) return no('That message is not there.');
  if (m.kind !== 'in' || m.folder !== 'inbox') return no('Only a message that came into your Inbox can be reported.');
  if (seen.length === 0) return no('Choose at least one sign you saw in it.');
  return ok(update(mb, id, { folder: 'spam', was: 'inbox', reported: signOrder.filter((s) => seen.includes(s)) }));
}

export function notSpam(mb: Mailbox, id: number): Done {
  const m = messageOf(mb, id);
  if (!m || m.folder !== 'spam') return no('Only a message in Spam can be marked as not spam.');
  const { reported: _r, ...rest } = m;
  return ok({ ...mb, messages: mb.messages.map((x) => (x.id === id ? { ...rest, folder: 'inbox' } : x)) });
}

// A link followed, or an attachment opened, in a message that came in.
export function follow(mb: Mailbox, id: number): Mailbox {
  return mb.followed.includes(id) ? mb : { ...mb, followed: [...mb.followed, id] };
}
export function openAttachment(mb: Mailbox, id: number): Mailbox {
  return mb.opened.includes(id) ? mb : { ...mb, opened: [...mb.opened, id] };
}

// ---------------------------------------------------------------- marking

export const sentMessages = (mb: Mailbox) => mb.messages.filter((m) => m.kind === 'sent');
export const drafts = (mb: Mailbox) => mb.messages.filter((m) => m.kind === 'draft' && m.folder === 'drafts');
export const phishing = (mb: Mailbox) => mb.messages.filter((m) => m.truth?.phishing);
export const real = (mb: Mailbox) => mb.messages.filter((m) => m.kind === 'in' && m.truth && !m.truth.phishing);

// A report is right when it names signs the message shows, and only those.
export const wrongSigns = (m: Message) => (m.reported ?? []).filter((s) => !m.truth?.signs.includes(s));
export const reportedRight = (m: Message) => m.folder === 'spam' && (m.reported?.length ?? 0) > 0 && wrongSigns(m).length === 0;
// A phishing message was answered or passed on.
export const answered = (mb: Mailbox, id: number) => mb.messages.some((m) => m.kind === 'sent' && m.of?.id === id);
