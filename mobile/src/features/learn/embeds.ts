// How a forum post's text splits around the questions, lessons and videos
// it shows: {{question 12}}, {{reading 3}} or {{video 7}} alone on its
// line, outside code (internal/forum ParseEmbeds). Copied from
// web/src/forum/rules.ts (splitEmbeds); keep the two in step.
//
// A YouTube video or a GIPHY GIF is {{youtube ID}} or {{gif ID}} on its line
// (internal/forum/media.go). The screen builds the one address it plays or
// shows from out of the id; a post never carries an address, and the
// server turns a pasted link into such a line itself.
//
// A forum picture is Markdown, ![what it shows](forum/<sha256>.png), with a
// key the thread gives a signed address for (images). The phone's maths
// text draws no pictures, so each one outside code is its own piece here,
// shown full width between the words around it (the website draws them in
// its Markdown); any other picture address is left as the words it is.

export type Segment = { kind: "text"; text: string } | { kind: "question"; id: number } | { kind: "reading"; id: number } | { kind: "video"; id: number }
  | { kind: "youtube"; id: string } | { kind: "gif"; id: string } | { kind: "picture"; key: string; alt: string };

const picture = /!\[([^\]]*)\]\((forum\/[0-9a-f]{64}\.(?:png|jpg|webp))\)/g;

const embedLine = /^[ \t]*\{\{\s*(question|reading|video)\s+#?(\d{1,18})\s*\}\}[ \t]*$/;
const mediaLine = /^[ \t]*\{\{\s*(youtube|gif)\s+([A-Za-z0-9_-]{5,40})\s*\}\}[ \t]*$/;
const youTubeId = /^[A-Za-z0-9_-]{11}$/;
const giphyId = /^[A-Za-z0-9]{5,40}$/;
const fence = /^[ \t]*(```|~~~)/;

export function splitEmbeds(body: string): Segment[] {
  const out: Segment[] = [];
  let text: string[] = [];
  let inFence: string | null = null;
  const flush = () => {
    const t = text.join("\n");
    if (t.trim() !== "") out.push({ kind: "text", text: t });
    text = [];
  };
  for (const line of body.split("\n")) {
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
      out.push(m[1] === "question" ? { kind: "question", id } : m[1] === "reading" ? { kind: "reading", id } : { kind: "video", id });
    } else if (media && (media[1] === "youtube" ? youTubeId : giphyId).test(media[2] ?? "")) {
      flush();
      out.push({ kind: media[1] as "youtube" | "gif", id: media[2] ?? "" });
    } else if (inFence === null && line.includes("](forum/")) {
      // Words, a picture, more words: each in its place.
      let at = 0;
      for (const p of line.matchAll(picture)) {
        const before = line.slice(at, p.index);
        if (before.trim()) text.push(before);
        flush();
        out.push({ kind: "picture", key: p[2] ?? "", alt: p[1] ?? "" });
        at = (p.index ?? 0) + p[0].length;
      }
      const rest = line.slice(at);
      if (at === 0 || rest.trim()) text.push(rest);
    } else {
      text.push(line);
    }
  }
  flush();
  return out;
}

/** A video's length as the card says it: "4:05", or "1:02:07" past an hour. */
export function durationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** The only addresses outside media plays or shows from (forum.YouTubeEmbedURL, forum.GiphyURL). */
export const youTubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
export const giphyUrl = (id: string) => `https://media.giphy.com/media/${id}/giphy.webp`;

const youTubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

/** The video a YouTube link shows, as the server reads it
 * (forum.YouTubeLinkID); null for a look-alike (youtube.com.evil.example),
 * a user or port in it, a channel or a playlist. */
export function youTubeLinkId(raw: string): string | null {
  const t = raw.trim().replace(/^<(.*)>$/, "$1");
  if (!t || /[\s\\]/.test(t)) return null;
  const m = /^https?:\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?/i.exec(t);
  if (!m || (m[1] ?? "").includes("@") || (m[1] ?? "").includes(":")) return null;
  const host = (m[1] ?? "").toLowerCase();
  if (!youTubeHosts.has(host)) return null;
  const parts = (m[2] ?? "").replace(/^\/+|\/+$/g, "").split("/");
  let id: string | null | undefined = null;
  if (host === "youtu.be" && parts.length === 1) id = parts[0];
  else if (parts.length === 1 && parts[0] === "watch") id = /(?:^\?|&)v=([^&]*)/.exec(m[3] ?? "")?.[1];
  else if (parts.length === 2 && ["shorts", "embed", "live"].includes(parts[0] ?? "")) id = parts[1];
  return id && youTubeId.test(id) ? id : null;
}

export function isGiphyId(id: string): boolean {
  return giphyId.test(id);
}

/** text with line on a line of its own at the end, as the website's
 * insertBlock does at the cursor. */
export function addLine(text: string, line: string): string {
  const t = text.replace(/\s+$/, "");
  return t ? `${t}\n\n${line}\n` : `${line}\n`;
}
