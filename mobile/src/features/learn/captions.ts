// A video's captions and speeds on the phone, as the website's player offers
// them (web/src/videos/player/choices.ts and VideoPlayer.tsx: Speed, and a
// caption language or Off).
//
// A video's ladder carries its captions inside the HLS stream as subtitle
// renditions (docs/videos.md, "Captions in the stream"), so the phone's own
// player shows them, inline and in its own full screen, in the viewer's
// caption style, with its own CC button: the app only chooses the track
// (subtitleFor). A video still original only is a plain MP4, which can
// carry no such track: there the phone reads the WebVTT itself (parseVtt)
// and draws the cue for the moment playing (cueAt) over the picture, as
// before. Pure, so the tests hold it.

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function speedLabel(rate: number): string {
  return rate === 1 ? "Normal" : `${rate}×`;
}

// The caption languages danitex's videos are made in, by name; Hermes's Intl
// may not know DisplayNames, so the common ones are written out.
const NAMES: Record<string, string> = { en: "English", yo: "Yoruba", ig: "Igbo", ha: "Hausa", fr: "French", pcm: "Pidgin", ar: "Arabic" };

/** A caption language as people say it: en → English; the code itself when
 * it is not known. */
export function languageName(code: string): string {
  const base = code.toLowerCase();
  if (NAMES[base]) return NAMES[base];
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    return name && name !== code ? name : code;
  } catch {
    return code;
  }
}

/** A video's caption languages for its card, by name as the player and
 * the website say them ("Captions: English, Yoruba"), never by code. */
export function captionsLine(codes: readonly string[]): string {
  return codes.length ? `Captions: ${codes.map(languageName).join(", ")}` : "";
}

export type Cue = { start: number; end: number; text: string };

// "01:02:03.500", "02:03.500" or "02:03,500" in seconds; NaN when it is not a time.
function seconds(t: string): number {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(t.trim());
  if (!m) return NaN;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0")) / 1000;
}

/** A WebVTT file's cues, in time order: their text with the markup (<i>,
 * <c.colour>, <00:01.000> times, voice tags) taken out and the entities
 * written out, since the phone draws plain text. Notes, styles and regions
 * are skipped; a cue that cannot be read is dropped, not the whole file. */
export function parseVtt(vtt: string): Cue[] {
  const blocks = String(vtt ?? "").replace(/^﻿/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const out: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue;
    const [from, rest] = lines[at].split("-->");
    const start = seconds(from);
    const end = seconds((rest ?? "").trim().split(/\s+/)[0] ?? "");
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const text = lines.slice(at + 1).join("\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
      .trim();
    if (text) out.push({ start, end, text });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The cue showing at t seconds, or null between cues. Cues may overlap; the
 * latest to start wins, as a viewer reads the newest line. A binary search:
 * this runs four times a second for the whole video. */
export function cueAt(cues: readonly Cue[], t: number): Cue | null {
  let lo = 0;
  let hi = cues.length - 1;
  let last = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t) { last = mid; lo = mid + 1; } else hi = mid - 1;
  }
  for (let i = last; i >= 0 && i > last - 4; i--) if (t < cues[i].end) return cues[i];
  return null;
}

/** The caption language a video starts with: captions are on, in English
 * when it has English, else in its first language; "" (Off) when it has
 * none. */
export function startLanguage(languages: readonly string[]): string {
  return languages.find((l) => l.toLowerCase() === "en") ?? languages[0] ?? "";
}

const base = (code: string) => code.toLowerCase().split("-")[0];

/** The stream's subtitle track for a caption language, or null for Off or
 * a language the stream does not have. The exact code wins; otherwise the
 * same language by its base (a phone may report en-US for en). */
export function subtitleFor<T extends { language: string }>(tracks: readonly T[], language: string): T | null {
  if (!language) return null;
  const want = language.toLowerCase();
  return tracks.find((t) => t.language.toLowerCase() === want) ?? tracks.find((t) => base(t.language) === base(want)) ?? null;
}

/** Which of the video's caption languages a track the phone chose is (the
 * viewer used the player's own CC menu): "" for none. */
export function languageOf(track: { language: string } | null | undefined, languages: readonly string[]): string {
  if (!track) return "";
  return subtitleFor(languages.map((language) => ({ language })), track.language)?.language ?? track.language;
}
