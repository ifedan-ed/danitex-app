// One video, played natively (expo-video: the phone's own HLS player, with
// its controls, full screen and picture in picture), shared by the video
// screen (app/(app)/learn/video/[id].tsx) and a lesson, which shows its first
// video inline near its top (the owner, 2026-11-16: "just show the video": a
// card that opened another screen read as one more step before watching).
// One player for both, so a fix to playback, captions or full screen reaches
// both at once.
//
// The video is asked for afresh when shown, so its signed links are new
// (they lapse, docs/videos.md), and again if they lapse while it is open.
// The player waits for that fresh answer: a copy kept from an earlier
// visit (react-query's cache, or another screen showing the same video)
// carries the place as it was then, and starting from it sent a reopened
// video back to an old place (the APK test, 2026-11-17: 0s instead of the
// 116s kept).
// Nothing plays until the viewer presses play.
//
// Low data: on mobile data it starts at 360p (features/learn/video.ts). On
// the video screen Quality lets the viewer choose Auto or a size, and the
// choice holds for this video until it is closed. A Cloudflare Stream video
// plays in Stream's own page, opened in the phone's browser sheet.
//
// Speed and captions, as the website's player has them: speeds from half to
// double, kept while the video is open (and through a change of quality),
// and a caption language or Off. Captions start on, in English.
//
// A ladder's captions are subtitle tracks inside its stream, so the phone's
// own player draws them, in its own full screen too, in the viewer's caption
// style; the chips here and the player's CC button choose the same track,
// each following the other. A video still original only (a plain MP4, no
// tracks) uses a WebVTT line below the picture (features/learn/captions.ts),
// outside the phone's native full screen. The browser build uses this
// layout for streams as well.
//
// Inline (in a lesson) it is the picture, its captions and its title alone:
// the Quality, Speed and Captions rows belong to the video screen, and a
// lesson is for reading around the video, not for its settings. The phone's
// own controls (CC, speed on iOS, full screen) are still on the picture.
//
// A signed-in viewer carries on where they stopped, on any device
// (videoResume.ts): the player starts at the kept place, with nothing said,
// and the place is saved as they watch.
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { useQuery } from "@tanstack/react-query";
import { useEventListener } from "expo";
import { VideoView, type SubtitleTrack, type VideoPlayer as Player_ } from "expo-video";
import { useLessonPlayer } from "./useLessonPlayer";
import * as WebBrowser from "expo-web-browser";

import type { Video } from "@/api/learn";
import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Button, Chip, ErrorBox, Loading, Note, useText } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";
import { cueAt, languageName, languageOf, parseVtt, SPEEDS, speedLabel, startLanguage, subtitleFor } from "./captions";
import { duration, linksExpired, qualities, sourceFor, type Quality } from "./video";
import { plainTitle } from "@/features/shared/plainMath";
import { useVideoResume } from "./videoResume";
import { applySpeed, applySubtitles, applyTimeUpdates } from "./playerControls";
import { loadPlaces } from "./videoPlaces";

/** A video by its id, fetched for fresh links and played. `inline` is the
 * lesson's form: a rounded picture and its title, no settings rows, and an
 * empty frame of the same size while it loads so the text under it does
 * not jump. */
export function VideoPlayer({ id, inline = false }: { id: number; inline?: boolean }) {
  const st = useSt();
  const [attempt, setAttempt] = useState(0);
  const video = useQuery({
    queryKey: ["videos", "one", id],
    queryFn: () => api.get("/api/v1/videos/{id}", { params: { id } }),
    enabled: id > 0,
    // Never from the cache: a link kept from yesterday has lapsed, and the
    // place in the video may have moved on since. Nothing is kept once the
    // screen closes (gcTime 0), and the player below waits for this
    // mount's own answer in case another screen holds a copy.
    staleTime: 0,
    gcTime: 0,
    meta: { noPersist: true },
  });
  // The places this phone sent are read from storage once per app run; the
  // start is the newer of those and the server's (videoResume.ts).
  const [placesRead, setPlacesRead] = useState(false);
  useEffect(() => {
    let on = true;
    void loadPlaces().then(() => { if (on) setPlacesRead(true); });
    return () => { on = false; };
  }, []);
  if (video.isPending || !video.isFetchedAfterMount || !placesRead) return inline ? <View style={[st.frame, st.round]} testID="video-loading" /> : <Loading />;
  if (video.error || !video.data) return <ErrorBox message={video.error?.message ?? "This video could not be opened."} onRetry={() => video.refetch()} />;
  // A new server answer may have the same URL. Recreate a failed native
  // player even then. Normal link renewal keeps the existing settings.
  const retry = async () => {
    const result = await video.refetch({ cancelRefetch: false });
    if (result.isSuccess) setAttempt((n) => n + 1);
  };
  return <Player key={`${id}:${attempt}`} v={video.data} onExpired={() => video.refetch()}
    onRetry={video.isFetching ? undefined : retry} inline={inline} />;
}

function Player({ v, onExpired, onRetry, inline }: { v: Video; onExpired: () => void; onRetry?: () => void; inline: boolean }) {
  const st = useSt();
  const text = useText();
  const [cellular, setCellular] = useState<boolean | null>(null);
  const [chosen, setChosen] = useState<Quality | undefined>(undefined);
  useEffect(() => { NetInfo.fetch().then((s) => setCellular(s.type === "cellular")).catch(() => setCellular(false)); }, []);
  // Ask for new links a little before these lapse.
  useEffect(() => {
    if (!v.links_expire_at) return;
    const ms = Date.parse(v.links_expire_at) - Date.now() - 30_000;
    if (ms <= 0) { if (linksExpired(v)) onExpired(); return; }
    const t = setTimeout(onExpired, ms);
    return () => clearTimeout(t);
  }, [v, onExpired]);
  const source = sourceFor(v, !!cellular, chosen);
  const url = source.kind === "hls" || source.kind === "original" ? source.url : null;
  const { player, viewRef, embeddedCaptions: inStream, streamFailed, browserStart, preparing } = useLessonPlayer(url, source.kind === "hls");
  const rememberPlace = useVideoResume(player, v);
  // Metadata may have loaded successfully while the actual stream failed.
  // Keep the failure tied to this player, so another quality can still work.
  const [failedPlayer, setFailedPlayer] = useState<Player_ | null>(null);
  useEventListener(player, "statusChange", ({ status }) => {
    if (status === "error") setFailedPlayer(player);
    if (status === "readyToPlay") setFailedPlayer(null);
  });
  const sizes = qualities(v);
  // Inline the lesson already names the topic, so only the length is shown.
  const topic = v.topic_name ?? "";

  const [speed, setSpeed] = useState(1);
  // A browser can reset playbackRate after the new source is attached.
  // Reapply the choice on load as well as when the viewer changes it.
  useEffect(() => { applySpeed(player, speed); }, [player, speed, url]);
  useEventListener(player, "sourceChange", () => applySpeed(player, speed));

  const tracks = useMemo(() => v.caption_tracks ?? [], [v.caption_tracks]);
  const languages = useMemo(() => tracks.map((c) => c.language), [tracks]);
  const [lang, setLang] = useState(() => startLanguage(languages));

  // The stream's subtitle tracks, as the player found them in this source
  // (a change of quality is a new one, its tracks found afresh). The chosen
  // language is put on the player whenever either changes. The player says
  // when its own CC menu chose another; that is taken only once our choice
  // is on this source, since a source starts with whatever the system picks.
  const [found, setFound] = useState<{ url: string | null; tracks: SubtitleTrack[] }>({ url: null, tracks: [] });
  const streamTracks = useMemo(() => (found.url === url ? found.tracks : []), [found, url]);
  const onPlayer = useRef<{ url: string | null; lang: string } | null>(null);
  useEventListener(player, "availableSubtitleTracksChange", ({ availableSubtitleTracks }) => setFound({ url, tracks: availableSubtitleTracks }));
  useEventListener(player, "sourceLoad", ({ availableSubtitleTracks }) => setFound({ url, tracks: availableSubtitleTracks }));
  useEffect(() => {
    if (!inStream || !streamTracks.length) return;
    onPlayer.current = { url, lang };
    applySubtitles(player, subtitleFor(streamTracks, lang));
  }, [player, inStream, streamTracks, lang, url]);
  useEventListener(player, "subtitleTrackChange", ({ subtitleTrack }) => {
    if (onPlayer.current?.url !== url) return;
    const chosen = languageOf(subtitleTrack, languages);
    if (chosen !== onPlayer.current.lang) {
      onPlayer.current = { url, lang: chosen };
      setLang(chosen);
    }
  });

  // Originals and streams in the browser build use the signed WebVTT.
  const track = inStream ? undefined : tracks.find((c) => c.language === lang);
  const vtt = useQuery({
    // By video and language: the signed address changes, the words do not.
    queryKey: ["videos", "captions", v.id, lang],
    queryFn: async () => {
      const res = await fetch(track!.url);
      if (!res.ok) throw new Error("The captions could not be loaded.");
      return parseVtt(await res.text());
    },
    enabled: !!track,
    staleTime: Infinity,
    meta: { noPersist: true },
  });
  const cues = useMemo(() => (track ? vtt.data ?? [] : []), [track, vtt.data]);
  // The player says where it is four times a second only while captions
  // are on; the line is set only when it changes, so the screen is drawn
  // again only then. The line is kept with the cues it came from, so other
  // cues (captions switched off, another language) show no stale line
  // until the player next reports: nothing has to clear it.
  const [said, setSaid] = useState<{ cues: typeof cues; text: string }>({ cues, text: "" });
  const line = said.cues === cues ? said.text : "";
  useEffect(() => { applyTimeUpdates(player, cues.length ? 0.25 : 0); }, [player, cues]);
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    const text = cueAt(cues, currentTime)?.text ?? "";
    setSaid((was) => (was.cues === cues && was.text === text ? was : { cues, text }));
  });

  // Inline the picture is rounded inside the lesson's margins and the title
  // lines up with the text; on the video screen it runs edge to edge.
  const frame = inline ? [st.frame, st.round] : st.frame;
  const pad = inline ? 0 : gutter;
  return (
    <View style={{ gap: inline ? 8 : 14 }} testID={inline ? `video-inline-${v.id}` : undefined}>
      {source.kind === "stream" ? (
        <View style={[frame, st.center]}>
          <Button kind="primary" icon="play" label="Play video" onPress={() => WebBrowser.openBrowserAsync(source.url)} />
        </View>
      ) : source.kind === "none" ? (
        <View style={[frame, st.center]}><Text style={st.none}>This video cannot be played yet. Try again later.</Text></View>
      ) : streamFailed || failedPlayer === player || player.status === "error" ? (
        <ErrorBox message={onRetry ? "The video could not be loaded. Check your connection." : "Trying the video again…"} onRetry={onRetry} />
      ) : cellular === null ? <View style={frame} /> : (
        <View style={inline ? st.round : undefined}>
          <View>
            <VideoView ref={viewRef} player={player} style={st.frame} nativeControls playsInline fullscreenOptions={FULLSCREEN} allowsPictureInPicture contentFit="contain" />
            {Platform.OS !== "web" && <PlayMark player={player} />}
            {browserStart && (
              <View style={st.markWrap} pointerEvents="box-none">
                <Button kind="primary" icon="play" label={preparing ? "Starting…" : "Play video"} busy={preparing} onPress={browserStart} testID="start-video" />
              </View>
            )}
          </View>
          {cues.length > 0 ? (
            <View style={st.cueWrap} testID="caption-strip">
              {line ? <Text style={st.cue} testID="caption-line">{line}</Text> : null}
            </View>
          ) : null}
        </View>
      )}
      <View style={{ paddingHorizontal: pad, gap: inline ? 2 : 6 }}>
        <Text style={inline ? st.inlineTitle : text.h2}>{plainTitle(v.title)}</Text>
        <Text style={text.muted}>{[inline ? "" : topic, v.duration_seconds ? duration(v.duration_seconds) : ""].filter(Boolean).join(" · ")}</Text>
      </View>
      {inline ? null : (<>
        {sizes.length > 0 && source.kind === "hls" ? (
          <View style={{ paddingHorizontal: gutter, gap: 8 }}>
            <Text style={text.label}>Quality</Text>
            <View style={st.chips}>
              {sizes.map((q) => <Chip key={String(q)} label={q === "auto" ? "Auto" : `${q}p`} on={source.quality === q}
                onPress={() => { rememberPlace(); setChosen(q); }} />)}
            </View>
            {cellular ? <Note tone="info" text="On mobile data, videos start at the smallest size to save your data. Choose a larger one if you like." /> : null}
          </View>
        ) : null}
        {source.kind === "hls" || source.kind === "original" ? (
          <View style={{ paddingHorizontal: gutter, gap: 8 }}>
            <Text style={text.label}>Speed</Text>
            <View style={st.chips}>
              {SPEEDS.map((s) => <Chip key={s} label={speedLabel(s)} on={speed === s} onPress={() => setSpeed(s)} testID={`speed-${s}`} />)}
            </View>
          </View>
        ) : null}
        {tracks.length > 0 && (source.kind === "hls" || source.kind === "original") ? (
          <View style={{ paddingHorizontal: gutter, gap: 8 }}>
            <Text style={text.label}>Captions</Text>
            <View style={st.chips}>
              <Chip label="Off" on={lang === ""} onPress={() => setLang("")} testID="captions-off" />
              {tracks.map((c) => <Chip key={c.language} label={languageName(c.language)} on={lang === c.language} onPress={() => setLang(c.language)} testID={`captions-${c.language}`} />)}
            </View>
            {vtt.error ? <ErrorBox message={vtt.error.message} onRetry={() => vtt.refetch()} /> : null}
          </View>
        ) : null}
      </>)}
    </View>
  );
}

/** How long the mark stays after playback starts or stops. */
const MARK_MS = 1000;

/** A large play or pause mark in the middle of the picture. The phone's own
 * controls stay (the scrubber, full screen, picture in picture), but inline
 * on an iPhone AVPlayerViewController hides them so fast after a tap in the
 * middle that the video starts or stops with no sign of it (the owner,
 * 2026-11-15). This follows the player itself (playingChange), not taps, so
 * it is right whatever started or stopped it: the native controls, the lock
 * screen, the end of the video. It shows the state just reached for a
 * second (play when it starts, pause when it stops), and the play mark
 * while paused. pointerEvents none: every touch still reaches the player. */
function PlayMark({ player }: { player: Player_ }) {
  const st = useSt();
  const [playing, setPlaying] = useState(player.playing);
  const [flash, setFlash] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEventListener(player, "playingChange", ({ isPlaying }) => {
    setPlaying(isPlaying);
    setFlash(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(false), MARK_MS);
  });
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  if (playing && !flash) return null;
  // Just paused: the pause mark for a second, then play (what a tap does).
  const name = playing ? "play" : flash ? "pause" : "play";
  return (
    <View style={st.markWrap} pointerEvents="none" testID={`video-mark-${playing ? "playing" : "paused"}`}>
      <View style={st.mark}><Icon name={name} size={34} color="#fff" /></View>
    </View>
  );
}

// The apps stay upright everywhere else, so full screen turns the video
// sideways itself: it fills a landscape screen either way round, and turning
// the phone back upright leaves full screen.
const FULLSCREEN = { enable: true, orientation: "landscape", autoExitOnRotate: true } as const;

// The stage is a player's: black, with white marks and captions on a black
// band, the same in both schemes. Only the title and the settings rows under
// it follow the theme.
const useSt = makeStyles((colors) => ({
  markWrap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  mark: { width: 68, height: 68, borderRadius: 34, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  frame: { width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000" },
  round: { borderRadius: 12, overflow: "hidden" },
  inlineTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  // The brand's deep ground, dark in both schemes, so its light words stay.
  center: { alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryDeep },
  none: { color: "#e6ece9", textAlign: "center", padding: 20 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  // Keep the diagram clear and reserve two lines between cues. Long
  // translations and larger text can use as much space as they need.
  cueWrap: { minHeight: 60, paddingHorizontal: 10, paddingVertical: 8, justifyContent: "center", backgroundColor: "#111b1b" },
  cue: { color: "#fff", fontSize: 16, lineHeight: 22, textAlign: "center" },
}));
