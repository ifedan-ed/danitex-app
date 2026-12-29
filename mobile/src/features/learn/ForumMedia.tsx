// Outside media in a forum post on the phone (docs/forum.md#media): a
// YouTube video and a GIPHY GIF, as the website shows them, and the
// pickers the post box opens to add one or a danitex video, and to show a
// bank question or link a lesson (the website's Question and Lesson
// buttons, web/src/forum/Composer.tsx LinkDialog): each puts its embed line
// in the post, which PostBody draws as the question's or the lesson's card.
//
// A YouTube video is a still frame until it is tapped, and only then is
// YouTube's player loaded (a web view each is heavy, and data is dear); it
// still does not start until the reader presses play. A GIF loads as it is
// scrolled to, from GIPHY's own address for its id.
import { useDeferredValue, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Modal } from "@/components/Modal";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/api/client";
import type { VideoHit } from "@/api/learn";
import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { Button, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, palettes, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";
import { durationText, giphyUrl, youTubeLinkId } from "./embeds";
import { embedLineFor, parseId } from "../../../../web/src/forum/rules";
import { YouTubePlayer } from "./YouTubePlayer";

export function YouTubeEmbed({ id }: { id: string }) {
  const [on, setOn] = useState(false);
  const b = useBrand();
  const st = useSt();
  return (
    <View style={st.media} accessibilityLabel="YouTube video">
      <View style={st.frame}>
        {on ? <YouTubePlayer id={id} /> : (
          <Pressable onPress={() => setOn(true)} style={[st.still, { backgroundColor: b.deep }]} accessibilityRole="button"
            accessibilityLabel="Load the YouTube video" testID={`youtube-${id}`}>
            <View style={st.play}><Icon name="play" size={22} color={b.deep} /></View>
            <Text style={st.stillText}>Tap to load the YouTube player</Text>
          </Pressable>
        )}
      </View>
      <Text style={st.caption}>YouTube</Text>
    </View>
  );
}

export function GifEmbed({ id }: { id: string }) {
  // GIFs come in every shape: the picture's own, once it has loaded.
  const [ratio, setRatio] = useState(16 / 9);
  const colors = useColors();
  const st = useSt();
  return (
    <View style={[st.media, { alignSelf: "flex-start", width: "80%" }]}>
      <Image source={{ uri: giphyUrl(id) }} style={{ width: "100%", aspectRatio: ratio, backgroundColor: colors.well }} contentFit="contain"
        accessibilityLabel="GIF" onLoad={(e) => e.source.width && e.source.height && setRatio(e.source.width / e.source.height)} testID={`gif-${id}`} />
      <Text style={[st.caption, { textAlign: "right" }]}>via GIPHY</Text>
    </View>
  );
}

type Picker = "video" | "gif" | "question" | "reading" | null;

/** The post box's Video and GIF buttons and their sheets. onLine gets the
 * embed line to put in the post. gifSearch: the server can search GIPHY
 * (limits.gif_search); without it, the sheet says to paste a GIPHY link,
 * which the server turns into the GIF. */
export function MediaButtons({ onLine, gifSearch, compact }: { onLine: (line: string) => void; gifSearch: boolean; compact?: boolean }) {
  const [open, setOpen] = useState<Picker>(null);
  const colors = useColors();
  const st = useSt();
  const pick = (line: string) => { setOpen(null); onLine(line); };
  return (
    <>
      {compact ? (
        // Beside a reply box: two round buttons, as a chat's attach buttons.
        <View style={{ flexDirection: "row", gap: 2 }}>
          <Pressable onPress={() => setOpen("question")} style={st.round} accessibilityRole="button" accessibilityLabel="Show a question" testID="media-question" hitSlop={4}>
            <Icon name="lists" size={20} color={colors.muted} />
          </Pressable>
          <Pressable onPress={() => setOpen("reading")} style={st.round} accessibilityRole="button" accessibilityLabel="Link a lesson" testID="media-reading" hitSlop={4}>
            <Icon name="book" size={20} color={colors.muted} />
          </Pressable>
          <Pressable onPress={() => setOpen("video")} style={st.round} accessibilityRole="button" accessibilityLabel="Add a video" testID="media-video" hitSlop={4}>
            <Icon name="film" size={20} color={colors.muted} />
          </Pressable>
          <Pressable onPress={() => setOpen("gif")} style={st.round} accessibilityRole="button" accessibilityLabel="Add a GIF" testID="media-gif" hitSlop={4}>
            <Icon name="sparkles" size={20} color={colors.muted} />
          </Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Button small icon="lists" label="Question" onPress={() => setOpen("question")} testID="media-question" />
          <Button small icon="book" label="Lesson" onPress={() => setOpen("reading")} testID="media-reading" />
          <Button small icon="film" label="Video" onPress={() => setOpen("video")} testID="media-video" />
          <Button small icon="sparkles" label="GIF" onPress={() => setOpen("gif")} testID="media-gif" />
        </View>
      )}
      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <KeyboardRoom style={{ justifyContent: "flex-end" }}>
          <Pressable style={[StyleSheet.absoluteFill, st.scrim]} onPress={() => setOpen(null)} accessibilityLabel="Close" />
          <SafeAreaView edges={["bottom", "left", "right"]} style={st.sheet}>
            {open === "video" ? <VideoPicker onPick={pick} /> : null}
            {open === "gif" ? <GifPicker onPick={pick} search={gifSearch} /> : null}
            {open === "question" || open === "reading" ? <LinkPicker kind={open} onPick={pick} /> : null}
          </SafeAreaView>
        </KeyboardRoom>
      </Modal>
    </>
  );
}

function VideoPicker({ onPick }: { onPick: (line: string) => void }) {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [q, setQ] = useState("");
  const [link, setLink] = useState("");
  const words = useDeferredValue(q.trim());
  const found = useQuery({ queryKey: ["videos", "search", words, 8], queryFn: () => api.get("/api/v1/videos/search", { query: { q: words || undefined, limit: 8 } }) });
  const yt = youTubeLinkId(link);
  const list: VideoHit[] = found.data ?? [];
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
      <Text style={text.h2}>Add a video</Text>
      <TextInput value={q} onChangeText={setQ} placeholder="Search danitex videos" placeholderTextColor={colors.subtle} style={st.input}
        accessibilityLabel="Search danitex videos" autoFocus testID="video-search" />
      {list.map((v) => (
        <Pressable key={v.id} onPress={() => onPick(`{{video ${v.id}}}`)} style={st.row} accessibilityRole="button" testID={`pick-video-${v.id}`}>
          <View style={st.badge}><Icon name="play" size={16} color={colors.muted} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.title} numberOfLines={2}>{plainTitle(v.title)}</Text>
            <Text style={text.small}>{[v.subject_name, v.topic_name, v.duration_seconds ? durationText(v.duration_seconds) : ""].filter(Boolean).join(" · ")}</Text>
          </View>
        </Pressable>
      ))}
      {found.isSuccess && list.length === 0 ? <Text style={text.small}>{`No danitex video matches “${words}”.`}</Text> : null}
      <Text style={text.label}>Or a YouTube link</Text>
      <TextInput value={link} onChangeText={setLink} placeholder="https://youtu.be/…" placeholderTextColor={colors.subtle} style={st.input}
        autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel="YouTube link" testID="youtube-link" />
      {link.trim() && !yt ? <Text style={[text.small, { color: colors.danger }]}>That is not a YouTube video link.</Text> : null}
      <Button kind="primary" label="Put the YouTube video in" disabled={!yt} onPress={() => yt && onPick(`{{youtube ${yt}}}`)} testID="youtube-add" />
    </ScrollView>
  );
}

/** A bank question by its number (#1234, under every question in Prep), or
 * a lesson found by its title or typed by number. Readers see the
 * question's options, never its answer (PostBody's card). */
function LinkPicker({ kind, onPick }: { kind: "question" | "reading"; onPick: (line: string) => void }) {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [raw, setRaw] = useState("");
  const [q, setQ] = useState("");
  const words = useDeferredValue(q.trim());
  const id = parseId(raw);
  const found = useQuery({
    queryKey: ["forums", "link-readings", words], enabled: kind === "reading" && words.length >= 2,
    queryFn: () => api.get("/api/v1/readings", { query: { q: words, limit: 6 } }),
  });
  const lessons = (found.data?.readings ?? []).slice(0, 6);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
      <Text style={text.h2}>{kind === "question" ? "Show a question" : "Link a lesson"}</Text>
      {kind === "reading" ? (
        <>
          <TextInput value={q} onChangeText={setQ} placeholder="Search lessons" placeholderTextColor={colors.subtle} style={st.input}
            accessibilityLabel="Search lessons" autoFocus testID="link-search" />
          {lessons.map((r) => (
            <Pressable key={r.id} onPress={() => onPick(embedLineFor("reading", r.id))} style={st.row} accessibilityRole="button" testID={`pick-reading-${r.id}`}>
              <View style={st.badge}><Icon name="book" size={16} color={colors.muted} /></View>
              <Text style={[st.title, { flex: 1 }]} numberOfLines={2}>{plainTitle(r.title)}</Text>
              <Text style={text.small}>{`#${r.id}`}</Text>
            </Pressable>
          ))}
        </>
      ) : null}
      <TextInput value={raw} onChangeText={setRaw} placeholder={kind === "question" ? "Question number, e.g. #1234" : "Or its number"} placeholderTextColor={colors.subtle}
        style={st.input} keyboardType="number-pad" autoFocus={kind === "question"} accessibilityLabel={kind === "question" ? "Question number" : "Lesson number"} testID="link-id" />
      <Button kind="primary" label="Put it in" disabled={id === null} onPress={() => id && onPick(embedLineFor(kind, id))} testID="link-add" />
    </ScrollView>
  );
}

function GifPicker({ onPick, search }: { onPick: (line: string) => void; search: boolean }) {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [q, setQ] = useState("");
  const words = useDeferredValue(q.trim());
  const found = useQuery({ queryKey: ["forums", "gifs", words], enabled: search, staleTime: 3_600_000,
    queryFn: () => api.get("/api/v1/forums/gifs", { query: { q: words || undefined } }) });
  const gifs = found.data?.gifs ?? [];
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
      <Text style={text.h2}>Add a GIF</Text>
      {search ? (
        <>
          <TextInput value={q} onChangeText={setQ} placeholder="Search GIFs" placeholderTextColor={colors.subtle} style={st.input}
            accessibilityLabel="Search GIFs" autoFocus testID="gif-search" />
          <View style={st.grid}>
            {gifs.map((g) => (
              <Pressable key={g.id} onPress={() => onPick(`{{gif ${g.id}}}`)} style={st.cell} accessibilityRole="button" accessibilityLabel={g.title || "GIF"} testID={`pick-gif-${g.id}`}>
                <Image source={{ uri: g.preview_url }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
              </Pressable>
            ))}
          </View>
          {found.error ? <Text style={text.small}>{found.error.message}</Text> : null}
          <Text style={st.attribution}>{found.data?.attribution ?? "Powered by GIPHY"}</Text>
          <Text style={text.small}>Or paste a GIPHY link on its own line in your post.</Text>
        </>
      ) : (
        <Text style={text.muted}>Copy a GIF’s link on GIPHY and paste it on its own line in your post: it shows as the GIF.</Text>
      )}
    </ScrollView>
  );
}

// The YouTube frame is a player's black, and its still the brand's deep
// ground (dark in both schemes) with a white play mark and white words: a
// video's own look, the same in both schemes.
const useSt = makeStyles((colors) => ({
  media: { gap: 4 },
  round: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
  frame: { aspectRatio: 16 / 9, borderRadius: 14, overflow: "hidden", backgroundColor: "#000" },
  still: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center", paddingLeft: 3 },
  stillText: { color: "#fff", fontSize: 13.5, fontWeight: "600" },
  caption: { color: colors.subtle, fontSize: 12 },
  // Light keeps the value this sheet always had; dark takes the theme's.
  scrim: { backgroundColor: colors === palettes.light ? "rgba(10,22,16,0.45)" : colors.scrim },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: gutter, paddingTop: 20, maxHeight: "85%" },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  badge: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  title: { color: colors.text, fontSize: 15, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  cell: { width: "31%", aspectRatio: 1, borderRadius: 10, overflow: "hidden", backgroundColor: colors.well },
  attribution: { color: colors.subtle, fontSize: 11, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", textAlign: "right" },
}));
