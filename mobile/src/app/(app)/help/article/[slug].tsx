// A help article, read with the lesson reader (its pictures at their phone
// size), with "Did this help?" as on the website and the related articles.
// Its contents (the website's "On this page": the ## headings, when there
// are two or more) sit above the text; a tap scrolls to the heading, by the
// same means as a lesson's contents (ReadingView's onHeadingAt). Above the
// title, its collection opens the collection's page, as the website's
// breadcrumb does (the library is the Help screen's cached query). Under the
// title, when it was last changed and Copy, which puts the article on the
// clipboard as Markdown with its links made whole, for pasting into an AI
// assistant: both the website's own (web/src/help/articleText.ts).
import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Button, Card, ErrorBox, Group, Loading, Row, SectionTitle, useText, useToast } from "@/components/ui";
import { PLATFORM_HOST } from "@/lib/config";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles } from "@/lib/theme";
import { ReadingView } from "@/features/learn/ReadingView";
import { plainTitle } from "@/features/shared/plainMath";
import { articleContents, articlePictures, helpKey } from "@/features/shared/help";
import { articleMarkdown, updatedAgo } from "../../../../../../web/src/help/articleText";

const FACES: ["sad" | "neutral" | "happy", string, string][] = [["sad", "😞", "No"], ["neutral", "😐", "A bit"], ["happy", "😀", "Yes"]];

export default function Article() {
  const slug = String(useLocalSearchParams<{ slug: string }>().slug);
  const a = useQuery({ queryKey: ["help", "article", slug], queryFn: () => api.get("/api/v1/help/articles/{slug}", { params: { slug } }), staleTime: 30 * 60_000 });
  const shown = useMemo(() => (a.data ? articlePictures(a.data) : null), [a.data]);
  const contents = useMemo(() => (shown ? articleContents(shown.body) : []), [shown]);
  const b = useBrand();
  const st = useSt();
  const text = useText();
  const library = useQuery({ queryKey: ["help", "library"], queryFn: () => api.get("/api/v1/help/library"), staleTime: 30 * 60_000 });
  const coll = library.data?.collections?.find((c) => c.slug === a.data?.collection);
  // Where things are drawn, kept without drawing again: the body's place in
  // the page, the reader's in the body, and each heading's in the reader.
  const scroller = useRef<ScrollView>(null);
  const at = useRef({ body: 0, reader: 0, heads: new Map<number, number>() });
  const onHeadingAt = useCallback((k: number, y: number) => { at.current.heads.set(k, y); }, []);
  const goTo = (k: number) => {
    const y = at.current.heads.get(k);
    if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, at.current.body + at.current.reader + y - 8), animated: true });
  };
  const toast = useToast();
  const copy = async () => {
    if (!a.data) return;
    try {
      await Clipboard.setStringAsync(articleMarkdown(a.data, `https://${PLATFORM_HOST}`));
      toast("Copied");
    } catch { toast("Could not copy", { error: true }); }
  };
  const [rated, setRated] = useState<string | null>(null);
  const rate = (r: "sad" | "neutral" | "happy") => {
    setRated(r);
    api.post("/api/v1/help/articles/{slug}/feedback", { rating: r }, { params: { slug } }).catch(() => {});
  };
  return (
    <Screen title="Help" scrollRef={scroller}>
      {a.isPending ? <Loading /> : a.error || !a.data || !shown ? <ErrorBox message={a.error?.message ?? "This article could not be opened."} onRetry={() => a.refetch()} /> : (
        <>
          <View style={{ paddingHorizontal: gutter, gap: 14 }} onLayout={(e) => { at.current.body = e.nativeEvent.layout.y; }}>
            {coll ? (
              <Pressable onPress={() => router.push(`/help/collection/${coll.slug}`)} accessibilityRole="link" hitSlop={6} style={{ alignSelf: "flex-start" }} testID="article-collection">
                <Text style={{ color: b.primary, fontWeight: "600", fontSize: 14 }}>{coll.title}</Text>
              </Pressable>
            ) : null}
            <Text style={text.h1}>{a.data.title}</Text>
            {a.data.summary ? <Text style={text.muted}>{a.data.summary}</Text> : null}
            <View style={st.meta}>
              <Text style={[text.small, { flex: 1 }]} testID="article-updated">{updatedAgo(a.data.updated, new Date())}</Text>
              <Button small icon="copy" label="Copy" onPress={() => void copy()} testID="article-copy" />
            </View>
            {contents.length ? (
              <Card style={{ gap: 2, backgroundColor: b.soft, borderColor: b.line }}>
                <Text style={[text.label, { marginBottom: 4 }]}>On this page</Text>
                {contents.map((h, i) => (
                  <Pressable key={h.k} onPress={() => goTo(h.k)} accessibilityRole="link" hitSlop={2} style={({ pressed }) => [st.toc, pressed && { opacity: 0.6 }]}
                    testID={`toc-${h.k}`}>
                    <Text style={[st.tocN, { color: b.primary }]}>{i + 1}</Text>
                    <Text style={st.tocText}>{plainTitle(h.text)}</Text>
                  </Pressable>
                ))}
              </Card>
            ) : null}
            <View onLayout={(e) => { at.current.reader = e.nativeEvent.layout.y; }}>
              <ReadingView body={shown.body} images={shown.images} sizes={shown.sizes} trusted={helpKey} size={16} onHeadingAt={onHeadingAt} />
            </View>
            <Card style={{ gap: 10, alignItems: "center" }}>
              <Text style={st.ask}>{rated ? "Thanks for telling us." : "Did this help?"}</Text>
              <View style={{ flexDirection: "row", gap: 18 }}>
                {FACES.map(([r, face, label]) => (
                  <Pressable key={r} onPress={() => rate(r)} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: rated === r }}
                    style={{ alignItems: "center", opacity: rated && rated !== r ? 0.4 : 1 }}>
                    <Text style={{ fontSize: 30 }}>{face}</Text>
                    <Text style={text.small}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          </View>
          {(a.data.related ?? []).length ? (
            <>
              <SectionTitle title="Related" />
              <Group>
                {(a.data.related ?? []).map((r, i, all) => <Row key={r.slug} icon="doc" title={r.title} last={i === all.length - 1} onPress={() => router.push(`/help/article/${r.slug}`)} />)}
              </Group>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  meta: { flexDirection: "row", alignItems: "center", gap: 10 },
  toc: { flexDirection: "row", gap: 10, paddingVertical: 6 },
  tocN: { width: 18, fontSize: 15, fontWeight: "800" },
  tocText: { flex: 1, color: colors.text, fontSize: 15 },
  // "Did this help?" had no colour of its own, so it took the system's black
  // and vanished on the dark card.
  ask: { color: colors.text, fontWeight: "700", fontSize: 16 },
}));
