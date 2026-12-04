// A forum post's text with the questions, lessons and videos it shows as
// cards between its paragraphs, as the website's PostBody does
// (web/src/forum/parts.tsx; docs/forum.md). The thread's answer carries
// each card's content by number (questions, readings, videos); a number it
// does not carry is one that is gone, and the card says so.
//
// A question shows as asked, never its answer ("try it yourself first"). A
// lesson opens the app's lesson screen. A video opens the app's player
// rather than playing inside the post: a phone plays one video at a time,
// full width, with its captions and quality. A YouTube video and a GIPHY
// GIF ({{youtube ID}}, {{gif ID}}) play and show in the post
// (features/learn/ForumMedia). A picture written in the post shows full
// width from the signed address the thread gives its key (images); the
// writing box's preview passes its own uploads the same way.
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";

import type { ForumThread } from "@/api/learn";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { useBrand } from "@/lib/brand";
import { makeStyles, useColors } from "@/lib/theme";
import { plainMath, plainTitle } from "@/features/shared/plainMath";
import { QuestionImage } from "@/features/prep/QuestionImage";
import { captionsLine } from "./captions";
import { durationText, splitEmbeds } from "./embeds";
import { GifEmbed, YouTubeEmbed } from "./ForumMedia";

type Cards = Pick<ForumThread, "questions" | "readings" | "videos"> & { images?: Record<string, string> };
const LETTERS = "ABCDEFGHIJ";

export function PostBody({ body, cards }: { body: string; cards: Cards }) {
  const segments = useMemo(() => splitEmbeds(body), [body]);
  return (
    <View style={{ gap: 10 }}>
      {segments.map((s, i) =>
        // The blank lines round a card are the card's own spacing here.
        s.kind === "text" ? <MathText key={i} text={s.text.replace(/^\n+|\n+$/g, "")} selectable />
          : s.kind === "question" ? <QuestionEmbed key={i} card={cards.questions?.[String(s.id)]} />
            : s.kind === "reading" ? <ReadingEmbed key={i} id={s.id} card={cards.readings?.[String(s.id)]} />
              : s.kind === "youtube" ? <YouTubeEmbed key={i} id={s.id} />
                : s.kind === "gif" ? <GifEmbed key={i} id={s.id} />
                  : s.kind === "picture" ? <PictureEmbed key={i} url={cards.images?.[s.key]} alt={s.alt} />
                  : <VideoEmbed key={i} id={s.id} video={cards.videos?.[String(s.id)]} />)}
    </View>
  );
}

function Gone({ what }: { what: string }) {
  const st = useSt();
  return <View style={st.embed}><Text style={st.gone}>{`This ${what} is not available any more.`}</Text></View>;
}

function PictureEmbed({ url, alt }: { url: string | undefined; alt: string }) {
  // Pictures come in every shape: the picture's own, once it has loaded.
  const [ratio, setRatio] = useState(4 / 3);
  const st = useSt();
  if (!url) return <Gone what="picture" />;
  return (
    <Image source={{ uri: url }} style={[st.picture, { aspectRatio: ratio }]} contentFit="contain" accessibilityLabel={alt || "Picture"}
      onLoad={(e) => e.source.width && e.source.height && setRatio(e.source.width / e.source.height)} testID="post-picture" />
  );
}

function QuestionEmbed({ card }: { card: Cards["questions"][string] | undefined }) {
  const b = useBrand();
  const st = useSt();
  if (!card) return <Gone what="question" />;
  const options = card.options ?? [];
  return (
    <View style={[st.embed, st.question, { borderLeftColor: b.primary }]} accessibilityLabel="A question from the bank" testID={`embed-question-${card.id}`}>
      <View style={st.head}>
        <Icon name="lists" size={15} color={b.primary} />
        <Text style={[st.kicker, { color: b.primary }]}>From the question bank</Text>
      </View>
      <MathText text={card.stem} style={st.stem} />
      {/* The card's own padding and the post's take more of the width than a question's page does. */}
      <QuestionImage imageKey={card.stem_image_key} size={card.stem_image_size} alt="The diagram for this question" inset={96} />
      {options.length > 0 ? (
        <View style={{ gap: 6 }}>
          {options.map((o, i) => (
            <View key={i} style={st.option}>
              <View style={st.letter}><Text style={st.letterText}>{LETTERS[i] ?? "•"}</Text></View>
              <View style={{ flex: 1 }}><MathText text={o} style={st.optionText} /></View>
            </View>
          ))}
        </View>
      ) : null}
      <Text style={st.note}>Try it yourself first: the answer is not shown here.</Text>
    </View>
  );
}

function ReadingEmbed({ id, card }: { id: number; card: Cards["readings"][string] | undefined }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  if (!card) return <Gone what="lesson" />;
  return (
    <Pressable onPress={() => router.push(`/learn/lesson/${id}` as never)} style={({ pressed }) => [st.embed, st.row, pressed && { backgroundColor: b.soft }]}
      accessibilityRole="link" accessibilityLabel={`Lesson: ${plainMath(card.title)}`} testID={`embed-reading-${id}`}>
      <View style={[st.badge, { backgroundColor: b.soft }]}><Icon name="book" size={20} color={b.primary} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.kicker, { color: b.primary }]}>Lesson</Text>
        <MathText text={card.title} style={st.title} />
        {card.summary ? <Text style={st.summary} numberOfLines={3}>{plainMath(card.summary)}</Text> : null}
      </View>
      <Icon name="right" size={18} color={colors.muted} />
    </Pressable>
  );
}

function VideoEmbed({ id, video }: { id: number; video: Cards["videos"][string] | undefined }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  if (!video) return <Gone what="video" />;
  const captions = video.captions ?? [];
  return (
    <Pressable onPress={() => router.push(`/learn/video/${id}` as never)} style={({ pressed }) => [st.embed, st.row, pressed && { backgroundColor: b.soft }]}
      accessibilityRole="link" accessibilityLabel={`Video: ${plainTitle(video.title)}`} testID={`embed-video-${id}`}>
      <View style={[st.badge, { backgroundColor: b.soft }]}><Icon name="play" size={20} color={b.primary} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.kicker, { color: b.primary }]}>danitex video explanation</Text>
        <Text style={st.title}>{plainTitle(video.title)}</Text>
        <Text style={st.summary}>{[video.duration_seconds > 0 ? durationText(video.duration_seconds) : "", captionsLine(captions)].filter(Boolean).join(" · ") || "Tap to play"}</Text>
      </View>
      <Icon name="right" size={18} color={colors.muted} />
    </Pressable>
  );
}

const useSt = makeStyles((colors) => ({
  picture: { width: "100%", borderRadius: 12, backgroundColor: colors.well },
  embed: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.well, padding: 12 },
  question: { borderLeftWidth: 3, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  kicker: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  stem: { color: colors.text, fontSize: 16, lineHeight: 23 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.card },
  optionText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  letter: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  letterText: { color: colors.muted, fontSize: 12.5, fontWeight: "800" },
  note: { color: colors.subtle, fontSize: 12.5 },
  gone: { color: colors.muted, fontSize: 14.5, fontStyle: "italic" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  badge: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  summary: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
}));
