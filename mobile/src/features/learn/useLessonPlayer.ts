import { useVideoPlayer } from "expo-video";
import type { LessonPlayer } from "./playerControls";

// iOS and Android play the signed source and its embedded tracks directly.
// The browser build uses useLessonPlayer.web.ts for the same controls.
export function useLessonPlayer(url: string | null, hls: boolean): LessonPlayer {
  const player = useVideoPlayer(url, (p) => { p.staysActiveInBackground = false; });
  return { player, embeddedCaptions: hls, streamFailed: false };
}
