// Whether a screen reader (VoiceOver on the iPhone, TalkBack on Android) is
// on, for anything that must draw differently while one is.
//
// One store for the whole app: a lesson draws hundreds of ReadingText
// blocks, and each asking the phone and listening on its own would be
// hundreds of native calls and listeners. Here the first block to draw asks
// once and starts one listener (screenReaderChanged); every later one reads
// the answer already held; the listener stops when the last block goes.
// Until the phone has answered, it counts as off (the usual case), and the
// blocks are drawn again if it turns out to be on.
import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

let on = false;
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

function set(value: boolean) {
  if (value === on) return;
  on = value;
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!stop) {
    // A change while the first answer is on its way wins over that answer.
    let changed = false;
    const sub = AccessibilityInfo.addEventListener?.("screenReaderChanged", (v: boolean) => { changed = true; set(!!v); });
    AccessibilityInfo.isScreenReaderEnabled?.().then((v) => { if (!changed && stop) set(!!v); }, () => {});
    stop = () => { sub?.remove(); stop = null; };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && stop) stop();
  };
}

const read = () => on;

/** True while VoiceOver or TalkBack is on; the component is drawn again when
 * it is turned on or off. */
export function useScreenReader(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
