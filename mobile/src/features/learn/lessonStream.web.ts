import type { firstFrame } from "../../../../web/src/videos/player/firstFrame";

// Attach one playlist to Expo’s video element. The caller owns cleanup
// when the learner switches quality, renews a link or leaves the screen.
export function attachLessonStream(video: HTMLVideoElement, url: string, Hls: typeof import("hls.js").default,
  fail: () => void, resume: () => void, first?: ReturnType<typeof firstFrame>) {
  video.preload = "none";
  if (!Hls.isSupported()) {
    // The browser can play the master itself. Setting a source while an
    // early play() is pending may leave it waiting with no request made.
    const waiting = !video.paused;
    video.src = url;
    first?.ready(resume);
    if (waiting) resume();
    return () => { video.removeAttribute("src"); };
  }

  // Expo web does not expose embedded subtitle tracks. Use the same
  // signed WebVTT and language controls as an original MP4, once only.
  const stream = new Hls({ autoStartLoad: false, capLevelToPlayerSize: true,
    subtitleTrackController: undefined, subtitleStreamController: undefined });
  let ready = false;
  let started = false;
  const start = () => {
    if (!ready || started) return;
    started = true;
    stream.startLoad(video.currentTime || -1);
  };
  stream.on(Hls.Events.MANIFEST_PARSED, () => {
    ready = true;
    first?.ready(start);
    if (!video.paused || video.currentTime > 0) start();
  });
  stream.on(Hls.Events.ERROR, (_, error) => {
    if (error.fatal) fail();
  });
  video.addEventListener("play", start);
  video.addEventListener("seeking", start);
  stream.loadSource(url);
  stream.attachMedia(video);
  return () => {
    video.removeEventListener("play", start);
    video.removeEventListener("seeking", start);
    stream.destroy();
  };
}
