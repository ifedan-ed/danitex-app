// A library title: its cover, who wrote it, what it is about, its chapters
// (with a headphones mark where a chapter can be listened to), and the
// EPUB and PDF to keep on the phone. A title this person may not read says
// so, as on the website, rather than offering buttons that would be refused.
//
// As the website's title page (web/src/library/LibraryPage.tsx): "Read it
// here" (and a tap on the cover) opens the book at its first page, the
// cover page where it has cover art, else its first chapter; the facts are
// a short list (subjects, published, by, time to read, length, level,
// language, ISBN), and each chapter says how long it takes to read.
import { Pressable, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, ErrorBox, Group, Loading, Note, Row, SectionTitle, useText, useToast } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { BookCover } from "@/features/learn/BookCover";
import { downloadAndShare } from "@/features/shared/download";
import { languageName } from "@/features/learn/captions";
import { clock } from "@/features/learn/listen";
import { bookTime, readingTime } from "../../../../../../../web/src/library/highlights";

const MIME = { epub: "application/epub+zip", pdf: "application/pdf" } as const;

export default function Book() {
  const slug = String(useLocalSearchParams<{ slug: string }>().slug);
  const toast = useToast();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const title = useQuery({ queryKey: ["library", "title", slug], queryFn: () => api.get("/api/v1/library/{slug}", { params: { slug } }) });
  const contents = useQuery({
    queryKey: ["library", "contents", slug],
    queryFn: () => api.get("/api/v1/library/{slug}/contents", { params: { slug } }),
    enabled: !!title.data?.may_read,
  });
  // The reader's own marks, for the My highlights row.
  const marks = useQuery({
    queryKey: ["library", "highlights", slug],
    queryFn: () => api.get("/api/v1/library/{slug}/highlights", { params: { slug } }),
    enabled: !!title.data?.may_read,
  });
  const markCount = (marks.data ?? []).length;
  const t = title.data;
  const chapters = contents.data ?? [];
  const readable = !!t?.may_read && chapters.length > 0;
  const open = () => {
    if (!t || !chapters[0]) return;
    router.push(t.cover?.version ? `/learn/book/${slug}/cover` : `/learn/book/${slug}/${chapters[0].slug}`);
  };
  const words = chapters.reduce((n, c) => n + c.words, 0);
  const isbns = (t?.formats ?? []).filter((f) => f.isbn);
  const facts: [string, string][] = t ? ([
    ["Subjects", (t.subjects ?? []).join(", ")],
    ["Published", t.year ? String(t.year) : ""],
    ["Published by", `${t.publisher}${t.imprint && t.imprint !== t.publisher ? ` (${t.imprint})` : ""}`],
    ["Time to read", words > 0 ? bookTime(words) : ""],
    ["Length", chapters.length > 0 ? `${chapters.length} chapter${chapters.length === 1 ? "" : "s"}` : ""],
    ["Level", t.level ?? ""],
    ["Language", t.language ? languageName(t.language) : ""],
    ["ISBN", isbns.map((f) => `${f.kind.toUpperCase()} ${f.isbn}`).join(" · ")],
  ] as [string, string][]).filter(([, v]) => v.trim() !== "") : [];
  const mb = (bytes: number) => `${(bytes / 1_048_576).toFixed(bytes < 10_485_760 ? 1 : 0)} MB`;
  const save = (kind: "epub" | "pdf") =>
    downloadAndShare(`/api/v1/library/${encodeURIComponent(slug)}/download/${kind}`, `${slug}.${kind}`, MIME[kind])
      .catch((e: Error) => toast(e.message || "The book could not be downloaded.", { error: true }));

  return (
    <Screen title="Book" refreshing={title.isRefetching} onRefresh={() => title.refetch()}>
      {title.isPending ? <Loading /> : title.error || !t ? <ErrorBox message={title.error?.message ?? "This book could not be opened."} onRetry={() => title.refetch()} /> : (
        <>
          <View style={st.top}>
            <Pressable onPress={open} disabled={!readable} accessibilityRole="button" accessibilityLabel={`Open ${t.title} at the first page`} testID="book-cover">
              <BookCover title={t} width={120} size="full" />
            </Pressable>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[text.h2, { fontSize: 21 }]}>{t.title}</Text>
              <Text style={text.muted}>{`${t.author}${t.edition ? ` · ${t.edition}` : ""}`}</Text>
            </View>
          </View>
          {readable ? (
            <Button kind="primary" icon="book" label="Read it here" onPress={open} style={{ marginHorizontal: gutter, marginTop: 16 }} testID="book-read" />
          ) : null}
          {facts.length ? (
            <View style={st.facts} testID="book-facts">
              {facts.map(([k, v]) => (
                <View key={k} style={st.fact}>
                  <Text style={st.factKey}>{k}</Text>
                  <Text style={st.factValue}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {t.summary ? <Text style={[text.body, { paddingHorizontal: gutter, marginTop: 16 }]}>{t.summary}</Text> : null}
          {!t.may_read ? (
            <Note tone="info" style={{ margin: gutter }} text="This book is for schools that subscribe to it. Ask your school whether it can be added." />
          ) : (
            <>
              {(t.formats ?? []).length ? (
                <View style={st.downloads}>
                  {(t.formats ?? []).map((f) => (
                    <Button key={f.kind} small icon="download" label={`${f.kind.toUpperCase()} · ${mb(f.bytes)}`} onPress={() => save(f.kind)} style={{ flex: 1 }} />
                  ))}
                </View>
              ) : null}
              {markCount > 0 ? (
                <Group style={{ marginTop: 16 }}>
                  <Row icon="edit" title="My highlights" sub={`${markCount} in this book, with your notes`} last onPress={() => router.push(`/learn/book/${slug}/highlights`)} testID="book-highlights-row" />
                </Group>
              ) : null}
              <SectionTitle title="Chapters" />
              {contents.isPending ? <Loading /> : contents.error ? <ErrorBox message={contents.error.message} onRetry={() => contents.refetch()} /> : (
                <Group>
                  {(contents.data ?? []).map((c, i, all) => (
                    <Row key={c.slug} title={c.heading || `Chapter ${c.index}`} last={i === all.length - 1}
                      sub={`${readingTime(c.words)}${c.audio_ms ? ` · ${clock(c.audio_ms / 1000)} of listening` : ""}`}
                      right={c.audio_ms ? <Icon name="speaker" size={18} color={colors.muted} /> : undefined}
                      onPress={() => router.push(`/learn/book/${slug}/${c.slug}`)} />
                  ))}
                </Group>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  top: { flexDirection: "row", gap: 16, paddingHorizontal: gutter, alignItems: "flex-end" },
  facts: { marginHorizontal: gutter, marginTop: 16, gap: 8 },
  fact: { flexDirection: "row", gap: 12 },
  factKey: { width: 110, color: colors.muted, fontSize: 14 },
  factValue: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "600" },
  downloads: { flexDirection: "row", gap: 10, paddingHorizontal: gutter, marginTop: 16 },
}));
