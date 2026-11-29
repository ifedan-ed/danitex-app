// One help collection: its icon, title and line, how many articles it
// holds, then its articles in order, each with its one line, as the
// website's collection page (web/src/help/CollectionPage.tsx). It reads the
// same library the Help screen has already fetched (one cached query), so
// opening a collection asks the server for nothing new.
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Empty, ErrorBox, Group, Loading, Row, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter } from "@/lib/theme";
import { articleCount, collectionIcon, collectionOf } from "@/features/shared/help";

export default function Collection() {
  const slug = String(useLocalSearchParams<{ slug: string }>().slug);
  const b = useBrand();
  const text = useText();
  const library = useQuery({ queryKey: ["help", "library"], queryFn: () => api.get("/api/v1/help/library"), staleTime: 30 * 60_000 });
  const found = collectionOf(library.data, slug);
  return (
    <Screen title="Help" refreshing={library.isRefetching} onRefresh={() => library.refetch()}>
      {library.isPending ? <Loading /> : library.error ? <ErrorBox message={library.error.message} onRetry={() => library.refetch()} /> : !found ? (
        <Empty icon="help" title="There is no collection here" text="It may have moved." />
      ) : (
        <>
          <View style={{ paddingHorizontal: gutter, flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
            <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: b.soft, alignItems: "center", justifyContent: "center" }}>
              <Icon name={collectionIcon(found.collection.icon)} size={24} color={b.primary} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={text.h1}>{found.collection.title}</Text>
              {found.collection.blurb ? <Text style={text.muted}>{found.collection.blurb}</Text> : null}
              <Text style={text.small}>{articleCount(found.articles.length)}</Text>
            </View>
          </View>
          <Group style={{ marginTop: 16 }}>
            {found.articles.map((a, i, all) => (
              <Row key={a.slug} icon="doc" title={a.title} sub={a.summary} last={i === all.length - 1}
                onPress={() => router.push(`/help/article/${a.slug}`)} testID={`help-article-${a.slug}`} />
            ))}
          </Group>
        </>
      )}
    </Screen>
  );
}
