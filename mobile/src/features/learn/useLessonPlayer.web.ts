import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createVideoPlayer, type VideoPlayer, type VideoView } from "expo-video";
import { firstFrame } from "../../../../web/src/videos/player/firstFrame";
import { attachLessonStream } from "./lessonStream.web";
import { applyTimeUpdates, type LessonPlayer } from "./playerControls";

// Expo's browser player puts its source directly on a video element. A
// browser without native HLS rejects that playlist before Play. Give the
// element to hls.js in that case, keeping Expo's controls and resume events.
export function useLessonPlayer(url: string | null, hls: boolean): LessonPlayer {
  // A new player for each quality or renewed address, as on the phones.
  const player = useMemo(() => createVideoPlayer(hls ? null : url), [hls, url]);
  const [failed, setFailed] = useState<VideoPlayer | null>(null);
  const frame = useRef<ReturnType<typeof firstFrame>>(null);
  const [preparing, setPreparing] = useState(false);
  const [started, setStarted] = useState<VideoPlayer | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const viewRef = useCallback((view: VideoView | null) => {
    setVideo(view?.nativeRef.current ?? null);
  }, []);

  useEffect(() => () => {
    applyTimeUpdates(player, 0);
    player.release();
  }, [player]);

  // Expo's play() discards the browser's promise. Keep the first tap
  // inside the user gesture, including before the playlist arrives.
  // The browser's own controls take over on play. Leave a paused diagram
  // clear of the launch button, even if a pending play rejects on pause.
  useEffect(() => {
    if (!video) return;
    const hide = () => setStarted(player);
    video.addEventListener("play", hide);
    return () => video.removeEventListener("play", hide);
  }, [player, video]);
  const launch = useCallback(() => {
    if (!video) return;
    video.focus({ preventScroll: true });
    void video.play().catch(() => {
      if (video.paused && video.played.length === 0 && !video.currentTime) {
        setStarted((active) => active === player ? null : active);
      }
    });
  }, [player, video]);

  useEffect(() => {
    if (!video || !hls || !url) return;
    const first = firstFrame(video);
    frame.current = first;
    let closed = false;
    let detach: (() => void) | undefined;
    const fail = () => { first?.stop(); if (!closed) setFailed(player); };
    void import("hls.js").then(({ default: Hls }) => {
      if (!closed) detach = attachLessonStream(video, url, Hls, fail, launch, first);
    }).catch(fail);
    return () => {
      closed = true;
      frame.current = null;
      first?.stop();
      detach?.();
    };
  }, [video, hls, url, player, launch]);

  const start = async () => {
    const current = frame.current;
    if (video && current && video.paused && video.readyState < 2) {
      setPreparing(true);
      const shouldPlay = await current.prepare();
      setPreparing(false);
      if (!shouldPlay || current !== frame.current) return;
    }
    launch();
  };
  return { player, viewRef, preparing, embeddedCaptions: false, streamFailed: failed === player,
    browserStart: video && started !== player ? start : undefined };
}
