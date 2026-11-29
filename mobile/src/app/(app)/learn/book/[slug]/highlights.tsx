// My highlights in one book, chapter by chapter in reading order
// (GET /api/v1/library/{slug}/highlights; nobody sees anybody else's), each
// chapter's heading opening it. The same highlights the website shows,
// made in either place (features/learn/highlights.ts); recoloured, noted
// and taken off here, and made in a chapter.
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Empty, ErrorBox, Loading, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter } from "@/lib/theme";
import { HighlightList } from "@/features/learn/HighlightList";
import { byChapter } from "@/features/learn/highlights";

export default function BookHighlights() {
  const b = useBrand();
  const text = useText();
  const slug = String(useLocalSearchParams<{ slug: string }>().slug);
  const marks = useQuery({ queryKey: ["library", "highlights", slug], queryFn: () => api.get("/api/v1/library/{slug}/highlights", { params: { slug } }) });
  const contents = useQuery({ queryKey: ["library", "contents", slug], queryFn: () => api.get("/api/v1/library/{slug}/contents", { params: { slug } }) });
  const groups = byChapter(marks.data ?? [], contents.data ?? []);
  return (
    <Screen title="My highlights" refreshing={marks.isRefetching} onRefresh={() => marks.refetch()} testID="book-highlights">
      <Text style={[text.muted, { paddingHorizontal: gutter, marginBottom: 6 }]}>Only you can see them. Press and hold a sentence in a chapter to highlight it, here or on the website.</Text>
      {marks.isPending ? <Loading /> : marks.error ? <ErrorBox message={marks.error.message} onRetry={() => marks.refetch()} /> : groups.length === 0 ? (
        <Empty icon="edit" title="No highlights yet" text="Press and hold a sentence in a chapter to highlight it. What you highlight is listed here, with your notes." />
      ) : groups.map((g) => (
        <View key={g.index} style={{ paddingHorizontal: gutter, marginTop: 16, gap: 10 }}>
          <Pressable onPress={() => g.slug && router.push(`/learn/book/${slug}/${g.slug}` as never)} disabled={!g.slug}
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityRole="link">
            <Text style={[text.h2, { fontSize: 17, flex: 1, color: g.slug ? b.primary : undefined }]}>{g.heading}</Text>
            {g.slug ? <Icon name="right" size={18} color={b.primary} /> : null}
          </Pressable>
          <HighlightList marks={g.marks} slug={slug} />
        </View>
      ))}
    </Screen>
  );
}
