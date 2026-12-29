// A library book's cover page, as the website's reader opens a book with
// a cover (web/src/library/ReadPage.tsx, CoverPage): the cover as large as
// the screen allows without scrolling or cropping, drawn at its own shape;
// a tap shows it full screen, and Start reading opens the first chapter.
// A book without cover art has no cover page: "Read it here" goes straight
// to its first chapter, and this screen, opened anyway, does the same.
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api, headersFor, urlOf } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Button, ErrorBox, Loading } from "@/components/ui";
import { usePageRoom } from "@/lib/page";
import { gutter } from "@/lib/theme";
import { BookCover } from "@/features/learn/BookCover";
import { ZoomView, type Zoomed } from "@/features/learn/ZoomView";

export default function BookCoverPage() {
  const slug = String(useLocalSearchParams<{ slug: string }>().slug);
  const title = useQuery({ queryKey: ["library", "title", slug], queryFn: () => api.get("/api/v1/library/{slug}", { params: { slug } }) });
  const contents = useQuery({ queryKey: ["library", "contents", slug], queryFn: () => api.get("/api/v1/library/{slug}/contents", { params: { slug } }),
    enabled: !!title.data?.may_read });
  const { height } = useWindowDimensions();
  const { width } = usePageRoom();
  const [zoom, setZoom] = useState<Zoomed | null>(null);
  const t = title.data;
  const first = contents.data?.[0];
  const cover = t?.cover;
  // Replace, not push: the cover is a page of the book, and Back from the
  // first chapter should not climb back through it twice.
  const start = () => { if (first) router.replace(`/learn/book/${slug}/${first.slug}`); };
  const noCover = !!t && !cover?.version;
  const firstSlug = first?.slug;
  useEffect(() => { if (noCover && firstSlug) router.replace(`/learn/book/${slug}/${firstSlug}`); }, [noCover, firstSlug, slug]);

  // The narrower of the column and what the screen's height leaves for it
  // (the head, the button and the home bar take about 260 points).
  const ratio = cover?.width && cover?.height ? cover.width / cover.height : 2 / 3;
  const drawn = Math.min(width - gutter * 2, (height - 260) * ratio);
  const full = urlOf(`/api/v1/library/${encodeURIComponent(slug)}/cover/full?v=${encodeURIComponent(cover?.version ?? "")}`);

  return (
    <Screen title={t?.title ?? "Book"}>
      {title.isPending || contents.isPending ? <Loading /> : title.error || contents.error || !t ? (
        <ErrorBox message={(title.error ?? contents.error)?.message ?? "This book could not be opened."} onRetry={() => { title.refetch(); contents.refetch(); }} />
      ) : (
        <View style={st.page}>
          <Pressable onPress={() => setZoom({ uri: full, alt: `Cover of ${t.title}`, caption: t.title, headers: headersFor(full) })} accessibilityRole="imagebutton"
            accessibilityLabel={`Cover of ${t.title}: view it full screen`} testID="cover-zoom">
            <BookCover title={t} width={Math.max(140, drawn)} size="full" />
          </Pressable>
          <Button kind="primary" icon="right" label="Start reading" disabled={!first} onPress={start} testID="cover-start" />
        </View>
      )}
      <ZoomView zoom={zoom} onClose={() => setZoom(null)} />
    </Screen>
  );
}

const st = StyleSheet.create({
  page: { alignItems: "center", gap: 20, paddingHorizontal: gutter, paddingTop: 8 },
});
