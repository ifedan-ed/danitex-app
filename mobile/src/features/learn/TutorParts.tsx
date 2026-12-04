// What the tutor's tools made, shown under its words, as the website shows
// them (web/src/tutor/TutorParts.tsx): a drawn graph or diagram, worked
// maths step by step, a quiz to start, a practice question the tutor wrote
// (answer behind a tap), one of danitex's videos or lessons, and what a
// question was about; a lesson's picture it showed, and a picture or clip
// the learner attached, with what the tutor read or heard from it. The
// tutor's own drawings come as data (PNG or SVG the API has cleaned), so
// nothing is fetched for them; a lesson's picture is its signed address,
// and an attachment is read from the API with the learner's token.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { SvgXml } from "react-native-svg";

import type { TutorPart } from "@/api/learn";
import { headersFor, urlOf } from "@/api/client";
import { Icon, type IconName } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Button } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { contrast, makeStyles, palettes, useColors } from "@/lib/theme";

import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

import { PRACTICE_LABEL } from "./CopyAnswer";
import { figureRatio, svgFromBase64 } from "./tutorFigure";
import { sizeText } from "./tutorAttach";
import { ZoomView, type Zoomed } from "./ZoomView";

export function TutorPartView({ part }: { part: TutorPart }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const [shown, setShown] = useState(false);
  switch (part.type) {
    case "image": {
      // Drawn at the picture's own shape (read from its first bytes; the
      // part carries no size), so a graph fills the bubble's width without
      // bands and a tall molecule is not squashed.
      if (part.mime === "image/svg+xml" && part.data) {
        const xml = svgFromBase64(part.data);
        return xml ? (
          <View style={st.figure}>
            <View style={{ width: "100%", aspectRatio: figureRatio(part.mime, part.data, xml) }} accessible accessibilityRole="image"
              accessibilityLabel={part.alt || "A drawing by the tutor"}>
              <SvgXml xml={xml} width="100%" height="100%" />
            </View>
            {part.alt ? <Text style={st.caption}>{part.alt}</Text> : null}
          </View>
        ) : null;
      }
      if (part.mime !== "image/png" || !part.data) return null;
      return (
        <View style={st.figure}>
          <Image source={{ uri: `data:image/png;base64,${part.data}` }} style={{ width: "100%", aspectRatio: figureRatio(part.mime, part.data) }}
            contentFit="contain" accessibilityLabel={part.alt || "A drawing by the tutor"} />
          {part.alt ? <Text style={st.caption}>{part.alt}</Text> : null}
        </View>
      );
    }
    case "maths":
      return (
        <View style={[st.box, { gap: 8 }]}>
          {part.latex ? <MathText text={`$$${part.latex}$$`} /> : null}
          {(part.steps ?? []).map((s, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={st.stepN}>{i + 1}.</Text>
              <View style={{ flex: 1, gap: 4 }}>
                <MathText text={s.text} style={st.small} selectable />
                {s.latex ? <MathText text={`$$${s.latex}$$`} style={st.small} /> : null}
              </View>
            </View>
          ))}
        </View>
      );
    case "quiz":
      return (
        <Card icon="lists" title={part.title ?? "A quiz"} sub={`${part.questions ?? 0} question${part.questions === 1 ? "" : "s"} · ${part.mode === "mock" ? "mock exam" : "practice"}`}
          action={<Button small kind="primary" icon="play" label="Start" onPress={() => router.push(`/prep/session/${part.session_id}`)} />} />
      );
    case "practice_question": {
      const w = part.written;
      if (!w) return null;
      return (
        <View style={[st.box, { gap: 8 }]}>
          <Text style={st.label}>{PRACTICE_LABEL}</Text>
          <MathText text={w.stem} style={st.small} selectable />
          {(w.options ?? []).map((o, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={st.stepN}>{String.fromCharCode(65 + i)}.</Text>
              <View style={{ flex: 1 }}><MathText text={o} style={st.small} /></View>
            </View>
          ))}
          {shown ? <MathText text={`**${w.correct_answer}**\n\n${w.explanation}`} style={st.small} selectable /> : null}
          <Pressable onPress={() => setShown(!shown)} accessibilityRole="button" hitSlop={6}>
            <Text style={{ color: b.primary, fontWeight: "700" }}>{shown ? "Hide the answer" : "Show the answer"}</Text>
          </Pressable>
        </View>
      );
    }
    case "video":
      return <Card icon="video" title={part.title ?? "Video"} sub={part.topic ?? null}
        action={<Button small icon="play" label="Watch" onPress={() => router.push(`/learn/video/${part.video_id}`)} />} />;
    case "lesson":
      return <Card icon="book" title={part.title ?? "Lesson"} sub={part.summary || part.topic || null}
        action={<Button small label="Read" onPress={() => router.push(`/learn/lesson/${part.lesson_id}`)} />} />;
    case "bank_question":
      return <Text style={[st.small, { color: colors.muted }]}>From the danitex question bank.</Text>;
    case "asked_about":
      return (
        <View style={[st.box, { borderLeftWidth: 3, borderLeftColor: b.primary }]}>
          <Text style={st.label}>{part.question_id ? "About this question" : "About the words you selected"}</Text>
          {part.quote ? <MathText text={part.quote} style={st.small} /> : null}
        </View>
      );
    case "picture":
      return <LessonPicture part={part} />;
    case "attachment":
      return <Attachment part={part} />;
    default:
      return null;
  }
}

/** One of a lesson's pictures that the tutor showed (show_picture), tapped
 * to open large. Its address is the lesson's own, signed for a while: in a
 * conversation opened again later it may have run out, and then the words
 * and the lesson's link stand in for it, as on the website. */
function LessonPicture({ part }: { part: TutorPart }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  // The link sits in the caption on the white frame: the brand's colour
  // when it reads on white (it does in light), else the frame's dark ink.
  const link = contrast(b.primary, colors.paper) >= 4.5 ? b.primary : colors.paperInk;
  const [gone, setGone] = useState(false);
  const [zoom, setZoom] = useState<Zoomed | null>(null);
  const alt = part.alt ?? "";
  const ratio = part.width && part.height ? part.width / part.height : 4 / 3;
  return (
    <View style={st.figure} testID="tutor-picture">
      {!gone && part.url ? (
        <Pressable onPress={() => setZoom({ uri: part.url!, alt, caption: alt })} accessibilityRole="imagebutton" accessibilityLabel={alt || "A picture from the lesson"}>
          <Image source={{ uri: part.url }} style={{ width: "100%", aspectRatio: ratio }} contentFit="contain" onError={() => setGone(true)} />
        </Pressable>
      ) : null}
      <Text style={st.caption}>
        {alt ? `${alt} · ` : ""}from the lesson{" "}
        <Text style={{ color: link, fontWeight: "700" }} onPress={() => router.push(`/learn/lesson/${part.lesson_id}`)} accessibilityRole="link">
          {part.title ?? "Lesson"}
        </Text>
      </Text>
      <ZoomView zoom={zoom} onClose={() => setZoom(null)} />
    </View>
  );
}

/** What the tutor made of a picture or sound clip the learner attached,
 * in the website's words (web/src/tutor/TutorParts.tsx, AttachmentView):
 * that it read or heard it, could not this time (`unread`), or that this
 * site reads no such thing; and, folded, what it read or heard, so the
 * learner can check what the tutor saw. */
export function attachmentCaption(part: Pick<TutorPart, "kind" | "bytes" | "read" | "unread">): string {
  const audio = part.kind === "audio";
  const state = part.read ? (audio ? "the tutor listened to it" : "the tutor read it")
    : part.unread ? (audio ? "the tutor could not listen to it this time" : "the tutor could not read it this time")
      : audio ? "the tutor cannot listen to clips on this site" : "the tutor cannot see pictures on this site";
  return `${audio ? "Sound clip" : "Picture"}${part.bytes ? ` · ${sizeText(part.bytes)}` : ""} · ${state}`;
}

function Attachment({ part }: { part: TutorPart }) {
  const b = useBrand();
  const st = useSt();
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState<Zoomed | null>(null);
  const audio = part.kind === "audio";
  // The file is the learner's alone, so it is read with their token.
  const uri = part.attachment_id ? urlOf(`/api/v1/tutor/attachments/${part.attachment_id}`) : "";
  return (
    <View style={{ gap: 6 }} testID="tutor-attachment">
      {uri && !audio ? (
        <Pressable onPress={() => setZoom({ uri, alt: "The picture you attached", caption: "The picture you attached", headers: headersFor(uri) })} accessibilityRole="imagebutton" accessibilityLabel="The picture you attached">
          <Image source={{ uri, headers: headersFor(uri) }} style={st.attached} contentFit="cover" />
        </Pressable>
      ) : null}
      {uri && audio ? <ClipPlayer uri={uri} /> : null}
      <Text style={st.attachedNote}>{attachmentCaption(part)}</Text>
      {part.read ? (
        <>
          <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={6} style={st.fold} testID="tutor-attachment-read">
            <Icon name={open ? "up" : "down"} size={14} color={b.primary} />
            <Text style={{ color: b.primary, fontWeight: "700", fontSize: 13.5 }}>{audio ? "What the tutor heard" : "What the tutor read"}</Text>
          </Pressable>
          {open ? <MathText text={part.read} style={[st.small, { fontSize: 14 }]} selectable /> : null}
        </>
      ) : null}
      <ZoomView zoom={zoom} onClose={() => setZoom(null)} />
    </View>
  );
}

/** A sound clip the learner attached (from the website: the phone records
 * into the box instead), played from the API with their token. */
function ClipPlayer({ uri }: { uri: string }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const player = useAudioPlayer({ uri, headers: headersFor(uri) });
  const status = useAudioPlayerStatus(player);
  const playing = !!status.playing;
  const toggle = () => {
    if (playing) { player.pause(); return; }
    // Played to its end, it starts again from the top.
    if (status.duration > 0 && status.currentTime >= status.duration - 0.2) void player.seekTo(0);
    player.play();
  };
  return (
    <View style={[st.box, st.card]}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={playing ? "Pause the clip" : "Play the clip you attached"}
        style={[st.cardIcon, { backgroundColor: b.primary }]} testID="tutor-clip-play">
        <Icon name={playing ? "pause" : "play"} size={18} color={b.onPrimary} />
      </Pressable>
      <Text style={{ flex: 1, color: colors.text, fontWeight: "600" }}>
        {status.duration > 0 ? `${clock(status.currentTime)} / ${clock(status.duration)}` : "The clip you attached"}
      </Text>
    </View>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Card({ icon, title, sub, action }: { icon: IconName; title: string; sub?: string | null; action?: React.ReactNode }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  return (
    <View style={[st.box, st.card]}>
      <View style={[st.cardIcon, { backgroundColor: b.soft }]}><Icon name={icon} size={18} color={b.primary} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <MathText text={title} style={{ fontSize: 15, fontWeight: "700", color: colors.text }} />
        {sub ? <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {action}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  // The tutor's drawings and a lesson's pictures are made for white paper,
  // so their frame stays white in dark, as on the website; the caption in
  // it takes light's muted ink, which reads on white in both schemes.
  figure: { backgroundColor: colors.paper, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 8, gap: 6 },
  caption: { color: palettes.light.muted, fontSize: 13, textAlign: "center" },
  box: { backgroundColor: colors.well, borderRadius: 12, padding: 12 },
  card: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  small: { fontSize: 15, lineHeight: 22, color: colors.text },
  stepN: { color: colors.muted, fontWeight: "700", fontSize: 15, minWidth: 18 },
  label: { color: colors.muted, fontSize: 12.5, fontWeight: "700" },
  attachedNote: { color: colors.muted, fontSize: 13 },
  fold: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" },
  // A faint ground while the learner's photo loads, over whichever bubble.
  attached: { width: 200, height: 150, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)" },
}));
