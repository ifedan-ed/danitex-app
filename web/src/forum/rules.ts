// The forum's rules for the pages, kept pure so they are tested without a
// browser: how a post's text splits around the questions and readings it
// shows, what the composer checks before sending (the API checks again),
// how times and notifications read, and where things link to.

import type { ForumNotification, ForumSort } from '../api/types';

export type Segment = { kind: 'text'; text: string } | { kind: 'question'; id: number } | { kind: 'reading'; id: number } | { kind: 'video'; id: number }
  | { kind: 'youtube'; id: string } | { kind: 'gif'; id: string };

// A question or a reading shown in a post: {{question 12}} or {{reading 3}}
// alone on its line, outside code (internal/forum ParseEmbeds).
// A video is one of danitex's own, by its number (internal/videos).
const embedLine = /^[ \t]*\{\{\s*(question|reading|video)\s+#?(\d{1,18})\s*\}\}[ \t]*$/;
// A YouTube video or a GIPHY GIF by its id (internal/forum/media.go): the
// page builds the one address it plays or shows from, never the post.
const mediaLine = /^[ \t]*\{\{\s*(youtube|gif)\s+([A-Za-z0-9_-]{5,40})\s*\}\}[ \t]*$/;
const youTubeId = /^[A-Za-z0-9_-]{11}$/;
const giphyId = /^[A-Za-z0-9]{5,40}$/;
const fence = /^[ \t]*(```|~~~)/;

export function splitEmbeds(body: string): Segment[] {
  const out: Segment[] = [];
  let text: string[] = [];
  let inFence: string | null = null;
  const flush = () => {
    const t = text.join('\n');
    if (t.trim() !== '') out.push({ kind: 'text', text: t });
    text = [];
  };
  for (const line of body.split('\n')) {
    const f = fence.exec(line);
    if (f) {
      inFence = inFence === null ? (f[1] ?? null) : f[1] === inFence ? null : inFence;
      text.push(line);
      continue;
    }
    const m = inFence === null ? embedLine.exec(line) : null;
    const media = inFence === null && !m ? mediaLine.exec(line) : null;
    if (m) {
      flush();
      const id = Number(m[2]);
      out.push(m[1] === 'question' ? { kind: 'question', id } : m[1] === 'reading' ? { kind: 'reading', id } : { kind: 'video', id });
    } else if (media && (media[1] === 'youtube' ? youTubeId : giphyId).test(media[2] ?? '')) {
      flush();
      out.push({ kind: media[1] as 'youtube' | 'gif', id: media[2] ?? '' });
    } else {
      text.push(line);
    }
  }
  flush();
  return out;
}

// embedLineFor is what the composer puts in for a question or a reading.
export function embedLineFor(kind: 'question' | 'reading' | 'video' | 'youtube' | 'gif', id: number | string): string {
  return `{{${kind} ${id}}}`;
}

// The only addresses outside media is played or shown from, built from
// the id (the server's forum.YouTubeEmbedURL and forum.GiphyURL). The
// player is YouTube's privacy-enhanced one, which sets no cookie until it
// is played; the GIF is GIPHY's WebP, far smaller than the GIF itself.
export const youTubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
export const giphyUrl = (id: string) => `https://media.giphy.com/media/${id}/giphy.webp`;

const youTubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const giphyHosts = new Set(['giphy.com', 'www.giphy.com', 'i.giphy.com', 'media.giphy.com', 'media0.giphy.com', 'media1.giphy.com',
  'media2.giphy.com', 'media3.giphy.com', 'media4.giphy.com']);

// mediaAddress reads raw as an http(s) address on one of hosts, with no
// user or port: a look-alike (youtube.com.evil.example) is not one.
function mediaAddress(raw: string, hosts: Set<string>): URL | null {
  const t = raw.trim().replace(/^<(.*)>$/, '$1');
  if (!t || /[\s\\]/.test(t) || !/^https?:\/\//i.test(t)) return null;
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  if (u.username || u.password || u.port || !hosts.has(u.hostname.toLowerCase())) return null;
  return u;
}

// The video or GIF a pasted link shows, as the server reads it
// (forum.YouTubeLinkID, forum.GiphyLinkID): the server rewrites such a line
// itself; the composer does it at once so the preview shows the player.
export function youTubeLinkId(raw: string): string | null {
  const u = mediaAddress(raw, youTubeHosts);
  if (!u) return null;
  const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
  let id: string | null | undefined = null;
  if (u.hostname.toLowerCase() === 'youtu.be' && parts.length === 1) id = parts[0];
  else if (parts.length === 1 && parts[0] === 'watch') id = u.searchParams.get('v');
  else if (parts.length === 2 && ['shorts', 'embed', 'live'].includes(parts[0] ?? '')) id = parts[1];
  return id && youTubeId.test(id) ? id : null;
}

export function giphyLinkId(raw: string): string | null {
  const u = mediaAddress(raw, giphyHosts);
  if (!u) return null;
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
  let id: string | undefined;
  if (host === 'giphy.com' || host === 'www.giphy.com') {
    if (parts.length === 2 && ['gifs', 'stickers', 'embed'].includes(parts[0] ?? '')) {
      id = parts[1];
      if (id && parts[0] !== 'embed' && id.includes('-')) id = id.slice(id.lastIndexOf('-') + 1);
    }
  } else if (host === 'i.giphy.com' && parts.length === 1) {
    id = parts[0]?.replace(/\.(gif|webp)$/, '');
  } else if (parts.length === 3 && parts[0] === 'media') {
    id = parts[1];
  } else if (parts.length === 4 && parts[0] === 'media' && parts[1]?.startsWith('v1.')) {
    id = parts[2];
  }
  return id && giphyId.test(id) ? id : null;
}

// mediaLineFor is the embed line a pasted text becomes, or null when it is
// not one YouTube or GIPHY link alone.
export function mediaLineFor(pasted: string): string | null {
  const t = pasted.trim();
  if (t.includes('\n')) return null;
  const y = youTubeLinkId(t);
  if (y) return embedLineFor('youtube', y);
  const g = giphyLinkId(t);
  return g ? embedLineFor('gif', g) : null;
}


// insertBlock puts a block on lines of its own at the cursor.
export function insertBlock(text: string, at: number, block: string): { text: string; cursor: number } {
  const before = text.slice(0, at);
  const after = text.slice(at);
  const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const tail = after.startsWith('\n') ? '' : '\n';
  const inserted = `${lead}${block}${tail}`;
  return { text: before + inserted + after, cursor: before.length + inserted.length };
}

// pictureMarkdown is a forum picture's Markdown.
export function pictureMarkdown(key: string, description: string): string {
  const alt = description.replace(/[[\]]/g, '').trim() || 'Picture';
  return `![${alt}](${key})`;
}

export function forumKey(src: string | undefined): src is string {
  return !!src && /^forum\/[0-9a-f]{64}\.(png|jpg|webp)$/.test(src);
}

// parseId reads "#123", "123" or a question's address as an id.
export function parseId(raw: string): number | null {
  const m = /(\d{1,18})\s*$/.exec(raw.trim());
  const n = m ? Number(m[1]) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export interface PostDraft {
  title?: string;
  body: string;
}

// problems are what the API would refuse, said before sending.
export function problems(d: PostDraft, maxChars: number, needTitle: boolean): string[] {
  const out: string[] = [];
  if (needTitle) {
    const t = (d.title ?? '').trim().replace(/\s+/g, ' ');
    if ([...t].length < 3) out.push('Give the thread a title of at least 3 characters.');
    else if ([...t].length > 200) out.push('Keep the title to 200 characters.');
  }
  const n = [...d.body.trim()].length;
  if (n === 0) out.push('Write something first.');
  else if (n > maxChars) out.push(`A post can be at most ${maxChars.toLocaleString('en-GB')} characters; this one is ${n.toLocaleString('en-GB')}.`);
  return out;
}

export const sorts: { value: ForumSort; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'new', label: 'New' },
  { value: 'top', label: 'Top' },
  { value: 'unanswered', label: 'Unanswered' },
];

export function sortFrom(raw: string | null): ForumSort {
  return sorts.some((s) => s.value === raw) ? (raw as ForumSort) : 'active';
}

export function pageFrom(raw: string | null): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 1 ? n : 1;
}

// ago is "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago",
// then the date.
export function ago(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
}

// A ban from posting as the forums' home page says it, and the note a new
// account sees above Post: one wording for the website and the app, which
// both read this file (mobile/metro.config.js).
export function banLine(ban: { until: string; reason: string }): string {
  const day = new Date(ban.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  return `You cannot post until ${day}: ${ban.reason}`;
}

export function newAccountNote(maxLinks: number): string {
  const links = maxLinks === 0 ? ' and cannot add links yet' : `, with at most ${plural(maxLinks, 'link')} a post`;
  return `New accounts post a little slower for the first few days${links}. It keeps spam out.`;
}

// What a notification says, and where it goes.
export function notificationText(n: ForumNotification): { text: string; to: string } {
  const who = n.actor ?? 'Someone';
  const thread = n.thread_title ? `“${n.thread_title}”` : 'a thread';
  const toThread = n.thread_id ? `/forums/t/${n.thread_id}${n.post_id ? `?post=${n.post_id}#post-${n.post_id}` : ''}` : '/forums';
  const toGroup = n.group_id ? `/forums/groups/${n.group_id}` : '/forums/groups';
  switch (n.kind) {
    case 'reply': return { text: `${who} replied to ${thread}`, to: toThread };
    case 'quote': return { text: `${who} quoted you in ${thread}`, to: toThread };
    case 'mention': return { text: `${who} mentioned you in ${thread}`, to: toThread };
    case 'accepted': return { text: `${who} accepted your answer in ${thread}`, to: toThread };
    case 'group_request': return { text: `${who} asked to join ${n.group_name || 'your group'}`, to: toGroup };
    case 'group_joined': return { text: `You are in: ${n.group_name || 'the group'}`, to: toGroup };
  }
  return { text: `${who} did something`, to: '/forums' };
}

export const reportReasons: { value: string; label: string }[] = [
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'abuse', label: 'Rude, bullying or abusive' },
  { value: 'answer_leak', label: 'Leaks a live exam paper or its answers' },
  { value: 'personal_info', label: 'Shares someone’s personal details' },
  { value: 'off_topic', label: 'Off topic for this board' },
  { value: 'other', label: 'Something else' },
];

// normaliseCode reads an invite code as people type it.
export function normaliseCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '');
}

// A group's invite as a link: /forums/invites/<code> on the platform's
// address, which opens the invite page (InvitePage.tsx) on the website and
// the group's join screen in the app (mobile lib/links). Shown as the code
// is, in two fives, so the link reads the same as the code beside it.
export function inviteLink(origin: string, code: string): string {
  const c = normaliseCode(code);
  return `${origin.replace(/\/$/, '')}/forums/invites/${c.length === 10 ? `${c.slice(0, 5)}-${c.slice(5)}` : c}`;
}

// The page a group's or board's list sends a new thread from.
export function newThreadPath(place: { board?: string; group?: number }): string {
  return place.group ? `/forums/groups/${place.group}/new` : `/forums/b/${place.board ?? ''}/new`;
}

export function threadPath(id: number, page = 1, post?: number): string {
  return `/forums/t/${id}${page > 1 ? `?page=${page}` : ''}${post ? `#post-${post}` : ''}`;
}

// The board kinds as the home page groups them.
export const kindTitles: Record<string, { title: string; text: string }> = {
  general: { title: 'Around danitex', text: 'Study tips, school life and news from the team.' },
  exam: { title: 'Exams and admission', text: 'JAMB, WAEC, NECO, Post-UTME and scholarships.' },
  subject: { title: 'Subjects', text: 'Ask and answer, one subject at a time.' },
};

// plainExcerpt is the start of a post for a list: one line, without its
// pictures, embedded questions, code blocks or Markdown marks; maths stays
// (the list draws it).
// A quoted post as it was written, shortened (the API sends its first 300
// characters): its paragraphs, lists and display maths kept, so a quote
// reads like the post. Pictures, code and embedded cards are left out, and
// maths the cut left open is dropped rather than shown as dollar signs.
export function quoteExcerpt(md: string): string {
  let text = md
    .replace(/```[\s\S]*?(```|$)/g, '')
    .replace(/^[ \t]*\{\{\s*(question|reading|video)\s+#?\d+\s*\}\}[ \t]*$/gm, '')
    .replace(/^[ \t]*\{\{\s*(youtube|gif)\s+[A-Za-z0-9_-]+\s*\}\}[ \t]*$/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const ellipsis = text.endsWith('…');
  if (ellipsis) text = text.slice(0, -1).trimEnd();
  if ((text.match(/\$\$/g) ?? []).length % 2 === 1) text = text.slice(0, text.lastIndexOf('$$')).trimEnd();
  if ((text.replace(/\$\$[\s\S]*?\$\$/g, '').match(/(?<!\\)\$/g) ?? []).length % 2 === 1) text = text.slice(0, text.lastIndexOf('$')).trimEnd();
  return ellipsis ? `${text}…` : text;
}

export function plainExcerpt(md: string, max = 180): string {
  const text = md
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    // Display maths reads as inline maths on one line.
    .replace(/\$\$([\s\S]*?)\$\$/g, (_m: string, tex: string) => ` $${tex.trim()}$ `)
    .replace(/^[ \t]*\{\{\s*(question|reading|video)\s+#?\d+\s*\}\}[ \t]*$/gm, ' ')
    .replace(/^[ \t]*\{\{\s*(youtube|gif)\s+[A-Za-z0-9_-]+\s*\}\}[ \t]*$/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = [...text];
  if (chars.length <= max) return text;
  // Never cut inside $…$: an unclosed dollar would show as text.
  let cut = chars.slice(0, max).join('');
  if ((cut.match(/(?<!\\)\$/g) ?? []).length % 2 === 1) cut = cut.slice(0, cut.lastIndexOf('$'));
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

// durationText is a video's length: "4:05", "1:02:09".
export function durationText(seconds: number): string {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export const aiCategoryLabels: Record<string, string> = {
  harassment: 'Harassment or bullying', hate: 'Hate', sexual: 'Sexual content', self_harm: 'Self-harm', violence: 'Violence or threats',
  spam: 'Spam or a scam', personal_data: 'Personal details', exam_cheating: 'Live exam questions',
  image_unchecked: 'Picture to check', unchecked: 'The checker could not be reached',
};

// The page a held, hidden or support answer leaves its writer with.
export function aiNotice(r: { held: boolean; hidden: boolean }): { title: string; description: string } | null {
  if (r.hidden) return { title: 'Hidden for now', description: 'Our checker thinks this breaks the forum’s rules, so only you can see it. A moderator will look at it.' };
  if (r.held) return { title: 'Waiting for a moderator', description: 'Only you can see it until a moderator has checked it. That is usually quick.' };
  return null;
}

// What a forum name must be, checked before saving (the API checks again);
// here, in the pure rules, so the phone app checks the same.
export function nameProblems(name: string, handle: string): string[] {
  const out: string[] = [];
  const n = [...name.trim()].length;
  if (n < 2 || n > 40) out.push('A display name is 2 to 40 characters.');
  if (name.includes('@')) out.push('Never use your email address as your name.');
  if (!/^[a-z0-9_]{3,30}$/.test(handle)) out.push('A handle is 3 to 30 lowercase letters, digits and underscores.');
  return out;
}
