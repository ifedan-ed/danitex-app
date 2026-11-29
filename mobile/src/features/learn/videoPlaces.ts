// The places in videos this phone sent to the server (videoResume.ts), kept
// on the phone too. The server's copy comes back with the video, but a place
// saved on leaving can still be on its way, or have failed for want of a
// connection, when the video is opened again; the player then starts from
// whichever of the two is newer (startOf in videoResume.ts).
//
// Kept apart from the player hook so signing out (lib/wipe.ts) can forget
// them without loading the player.
import AsyncStorage from "@react-native-async-storage/async-storage";

/** A place as this phone last sent it: seconds, and when (ms since 1970). */
export type Place = { pos: number; at: number };

// The places this phone sent, by video, read once from storage at start-up
// and written through on every save. In memory first, so the start is known
// at once when a video opens; on disk so a place sent while offline (the
// PUT failed) still counts after the app is closed.
// One person's (what they watched): lib/wipe.ts removes it on signing out.
export const STORE_KEY = "dx:video-places";
/** Only the most recent this many are kept: a place is a small help, not a
 * history, and the server keeps every one anyway. */
const KEEP = 200;
const places = new Map<number, Place>();
let loaded: Promise<void> | null = null;

/** Reads the kept places once; every caller waits on the same read. A broken
 * or missing entry is simply no places (the server's still count). */
export function loadPlaces(): Promise<void> {
  loaded ??= AsyncStorage.getItem(STORE_KEY)
    .then((raw) => {
      const rows = raw ? (JSON.parse(raw) as [number, Place][]) : [];
      // A place noted before the read finished is newer: keep it.
      for (const [id, p] of rows) if (!places.has(id)) places.set(id, p);
    })
    .catch(() => undefined);
  return loaded;
}

/** Notes a place sent for a video, newest last, and writes the list. */
export function notePlace(id: number, pos: number, at: number) {
  places.delete(id);
  places.set(id, { pos, at });
  while (places.size > KEEP) places.delete(places.keys().next().value!);
  AsyncStorage.setItem(STORE_KEY, JSON.stringify([...places])).catch(() => undefined);
}

/** The place this phone last sent for a video, if any. */
export function placeOf(id: number): Place | undefined {
  return places.get(id);
}

/** Forgets the places held in memory (signing out, after lib/wipe.ts has
 * removed the stored copy; and tests). The next read starts afresh. */
export function forgetPlaces() {
  places.clear();
  loaded = null;
}
