// Which address a video plays from on the phone, and at what size.
//
// The API says how a video plays (docs/videos.md, "The player"): `hls`, its
// ladder (1080p down to 360p) behind a signed master playlist; `original`,
// the signed MP4 while the ladder is being made; `stream`, the older
// Cloudflare Stream player, which only plays in its own page; or nothing yet.
//
// Low data (docs/mobile-apps.md): on mobile data a video starts at 360p, the
// smallest size, by playing the master held to that one size, which the
// origin serves beside the master (`<…>/master.m3u8` → `<…>/master_360p.m3u8`,
// internal/videos/hls/subtitles.go) under the same signed token. On Wi-Fi it
// plays the master and the phone picks the size. The viewer can change
// either way (Quality). expo-video cannot cap the size of a master playlist,
// so a one-size master is how a size is held; a master, not the size's own
// playlist, since only a master can name the captions.
import type { Video, VideoHit } from "@/api/learn";

export type Quality = "auto" | number;

export type Source =
  | { kind: "hls" | "original"; url: string; quality: Quality }
  | { kind: "stream"; url: string }
  | { kind: "none" };

/** The sizes the viewer can choose, largest first: Auto, then the ladder. */
export function qualities(v: Pick<Video, "hls_levels" | "playback">): Quality[] {
  if (v.playback !== "hls") return [];
  const levels = [...(v.hls_levels ?? [])].sort((a, b) => b - a);
  return levels.length ? ["auto", ...levels] : [];
}

/** The master held to one size, beside the master. Null when the address is
 * not a master playlist (then only the master plays). */
export function renditionUrl(master: string, height: number): string | null {
  const m = /^(.*\/)master\.m3u8(\?.*)?$/.exec(master);
  return m ? `${m[1]}master_${height}p.m3u8${m[2] ?? ""}` : null;
}

/** The size to start at: the smallest on mobile data, Auto otherwise; a
 * size the viewer chose wins when the video has it. */
export function startQuality(v: Pick<Video, "hls_levels" | "playback">, cellular: boolean, chosen?: Quality): Quality {
  const q = qualities(v);
  if (!q.length) return "auto";
  if (chosen !== undefined && q.includes(chosen)) return chosen;
  if (!cellular) return "auto";
  const sizes = q.filter((x): x is number => x !== "auto");
  return sizes[sizes.length - 1] ?? "auto";
}

export function sourceFor(v: Video | VideoHit, cellular: boolean, chosen?: Quality): Source {
  if (v.playback === "hls" && v.hls_url) {
    const quality = startQuality(v, cellular, chosen);
    const url = quality === "auto" ? v.hls_url : renditionUrl(v.hls_url, quality);
    return url ? { kind: "hls", url, quality } : { kind: "hls", url: v.hls_url, quality: "auto" };
  }
  if (v.playback === "original" && v.original_url) return { kind: "original", url: v.original_url, quality: "auto" };
  if ((v.playback === "stream" || !v.playback) && v.player_url) return { kind: "stream", url: v.player_url };
  return { kind: "none" };
}

/** "12:05" or "1:02:03" for a length in seconds. */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** Whether the signed links have lapsed (the player then asks the API for
 * the video again, as the website's does). */
export function linksExpired(v: Pick<Video, "links_expire_at">, now = Date.now()): boolean {
  return !!v.links_expire_at && Date.parse(v.links_expire_at) <= now;
}

/** The subjects that have a video, by name, from the newest videos: the
 * Videos screen's chips, so a chip never leads to nothing (the website's
 * WatchPage reads them the same way). */
export function subjectsOf(list: readonly { subject_id?: number | null; subject_name?: string | null }[]): [number, string][] {
  const m = new Map<number, string>();
  for (const v of list) if (v.subject_id && v.subject_name) m.set(v.subject_id, v.subject_name);
  return [...m].sort((a, b) => a[1].localeCompare(b[1]));
}
