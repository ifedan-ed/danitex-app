// Settings put on an expo-video player (VideoPlayer.tsx, videoResume.ts).
//
// The player useVideoPlayer gives is a native object, not React data: its
// place, speed, subtitle track and how often it reports the time are
// properties written to tell it what to do, and expo-video has no method
// for them. React's rules treat whatever a hook gives, or is given, as
// fixed, and cannot tell this handle from a component's state, so writing
// `player.playbackRate = 1.5` in a component reads to them as changing a
// value React owns. The writes are made here instead, one named function
// per setting. Call them only from effects and event handlers, never while
// drawing, as with any instruction to the player.
import type { Ref } from "react";
import type { SubtitleTrack, VideoPlayer, VideoView } from "expo-video";

/** Both players use Expo controls. Only a browser needs a launch button
 * while its streaming library and the first playlist are on the way. */
export interface LessonPlayer {
  player: VideoPlayer;
  viewRef?: Ref<VideoView>;
  embeddedCaptions: boolean;
  streamFailed: boolean;
  browserStart?: () => void;
  preparing?: boolean;
}

/** Moves the player to `seconds` from the start. */
export function seekTo(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}

/** Sets the speed (1 is normal). */
export function applySpeed(player: VideoPlayer, rate: number) {
  player.playbackRate = rate;
}

/** Shows this subtitle track, or none (null). */
export function applySubtitles(player: VideoPlayer, track: SubtitleTrack | null) {
  player.subtitleTrack = track;
}

/** How often, in seconds, the player sends timeUpdate; 0 stops it. */
export function applyTimeUpdates(player: VideoPlayer, seconds: number) {
  player.timeUpdateEventInterval = seconds;
}
