// Carrying on where you stopped (docs/videos.md): a signed-in person's place
// in a video is kept on their account, so the phone starts where the
// website or the desktop app left off, and the other way round.
//
// The video's own answer (GET /api/v1/videos/{id}, asked afresh each time it
// is shown: VideoPlayer waits for that answer and never starts from a copy
// kept from an earlier visit) carries the kept place in `position`. The
// phone also keeps the last place it sent for each video (places below),
// because a place saved on leaving may not have reached the server, or may
// not be in a quick answer, by the time the video is opened again. The
// start is whichever of the two is newer, by the time each was taken
// (client_at), so neither a stale answer nor an old place on this phone
// wins over a newer one from the website.
//
// The player is sent there once it is ready to play, with nothing said (at
// the end too: the player's own play button starts again from there), and
// the place is saved:
//   - every ten seconds while it plays (one small PUT, never awaited, so
//     playback never waits on it);
//   - when it stops (pause, the end, the native controls, the lock screen);
//   - when the app goes to the background, and when the screen closes.
// The phone's player says nothing about seeks. Read its place just before
// a quality change too, as the viewer can move the slider while paused.
//
// A new source (a quality chosen, links renewed) is a new load from the
// start; the player is sent back to where it was, so neither costs the
// viewer their place.
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useEventListener } from "expo";
import type { VideoPlayer } from "expo-video";

import { api } from "@/api/client";
import type { Video } from "@/api/learn";
import { notePlace, placeOf, type Place } from "./videoPlaces";
import { seekTo } from "./playerControls";

/** One save at most this often while playing. */
export const SAVE_EVERY_MS = 10_000;
/** A place this early is not worth carrying on from (nor kept by the server). */
export const MIN_SECONDS = 5;

/** Where the first play starts: the newer of the server's kept place and
 * this phone's own, or the beginning. The server's carries the time it was
 * taken (client_at); one without that time (written before the field
 * existed) loses to any place this phone holds, which can only be newer
 * than the answer's copy if it was sent after it. */
export function startOf(v: Pick<Video, "position">, local?: Place): number {
  const server = v.position;
  const serverAt = server?.client_at ? Date.parse(server.client_at) : -Infinity;
  const at = local && local.at > serverAt ? local.pos : server?.position_seconds ?? 0;
  return at >= MIN_SECONDS ? at : 0;
}

/** Whether a place is worth a write: played, past the first seconds, and a
 * second or more from the last one sent. */
export function shouldSave(pos: number, lastSent: number, started: boolean): boolean {
  return started && Number.isFinite(pos) && pos >= MIN_SECONDS && Math.abs(pos - lastSent) >= 1;
}

export function useVideoResume(player: VideoPlayer, v: Video) {
  const id = v.id;
  // The start is taken from the first answer only (the ref's first value):
  // a later one (renewed links) comes while the viewer is already somewhere
  // else in the video.
  // at: where the player was at its last tick. The player is released
  // before this hook's cleanup runs (useVideoPlayer's comes first, and a
  // new source is a new player), so the place on leaving, or on a change
  // of quality, is read from here rather than from the player.
  const first = startOf(v, placeOf(id));
  const s = useRef({ seekTo: first, lastSent: first || -1, started: false, at: 0, dur: 0 });

  const send = useCallback((pos: number, dur: number) => {
    s.current.lastSent = pos;
    const now = Date.now();
    const position = Math.min(Math.max(pos, 0), 86400);
    // Kept here as well as sent: the next opening starts from it even if
    // this PUT is still on its way, or fails for want of a connection.
    notePlace(id, position, now);
    const body = {
      position_seconds: position,
      duration_seconds: dur > 0 && Number.isFinite(dur) ? Math.min(dur, 86400) : undefined,
      client_at: new Date(now).toISOString(),
    };
    api.put("/api/v1/videos/{id}/position", body, { params: { id } }).catch(() => undefined);
  }, [id]);

  // note reads the player's place into s.at (a property read, no render).
  const note = useCallback(() => {
    try {
      s.current.at = player.currentTime;
      s.current.dur = player.duration;
    } catch {
      // released: the last tick's place stands
    }
  }, [player]);
  const save = useCallback(() => {
    note();
    if (shouldSave(s.current.at, s.current.lastSent, s.current.started)) send(s.current.at, s.current.dur);
  }, [note, send]);

  // A new player (another quality, renewed links) starts from the
  // beginning: send it to where the last one was.
  const seek = useCallback(() => {
    const at = s.current.seekTo;
    s.current.seekTo = 0;
    if (at > 0) seekTo(player, at);
  }, [player]);
  useEffect(() => {
    if (s.current.started) s.current.seekTo = s.current.at;
    if (player.status === "readyToPlay") seek();
  }, [player, seek]);
  useEventListener(player, "statusChange", ({ status }) => { if (status === "readyToPlay") seek(); });

  // While playing: the place noted every second, saved every ten. Retire
  // the old player's timer even if switching source gives no pause event.
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, [player]);
  useEventListener(player, "playingChange", ({ isPlaying }) => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (isPlaying) {
      s.current.started = true;
      let ticks = 0;
      timer.current = setInterval(() => {
        ticks += 1;
        if (ticks % (SAVE_EVERY_MS / 1000) === 0) save();
        else note();
      }, 1000);
    } else {
      save();
    }
  });

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => { if (state !== "active") save(); });
    return () => sub.remove();
  }, [save]);
  // Leaving the screen: the last place, once.
  useEffect(() => () => {
    const { at, dur, lastSent, started } = s.current;
    if (shouldSave(at, lastSent, started)) send(at, dur);
  }, [send]);

  // The replacement cannot tell us where the preceding player was. If it
  // is still loading a previous change, keep its pending destination.
  return () => {
    if (s.current.started && !s.current.seekTo) note();
  };
}
