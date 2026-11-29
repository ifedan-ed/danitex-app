// The danitex Library's shelf (docs/library.md): every title, searched by
// title or author, one row each as the website's shelf has them: the cover,
// title, author, publisher and year, the summary, and its subjects and
// level as pills. A title for subscribed schools is listed for everyone and
// marked so, as on the website.
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { router } from "expo-router";

import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Card, Empty, ErrorBox, Loading } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { BookCover } from "@/features/learn/BookCover";
import { useLibrary } from "@/features/learn/queries";

export default function Library() {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), 300); return () => clearTimeout(t); }, [typed]);
  const shelf = useLibrary(q);
  const colors = useColors();
  const st = useSt();
  return (
    <Screen title="Library" refreshing={shelf.isRefetching} onRefresh={() => shelf.refetch()}>
      <View style={st.search}>
        <Icon name="search" size={20} color={colors.subtle} />
        <TextInput value={typed} onChangeText={setTyped} placeholder="Search by title or author" placeholderTextColor={colors.subtle}
          style={st.input} autoCorrect={false} returnKeyType="search" accessibilityLabel="Search the library" />
      </View>
      {shelf.isPending ? <Loading /> : shelf.error ? <ErrorBox message={shelf.error.message} onRetry={() => shelf.refetch()} /> :
        (shelf.data ?? []).length === 0 ? <Empty icon="book" title={q ? `Nothing matches “${q}”` : "No books on the shelf yet"} /> : (
          <View style={st.list}>
            {(shelf.data ?? []).map((t) => (
              <Card key={t.slug} style={st.row} onPress={() => router.push(`/learn/book/${t.slug}`)} testID={`shelf-${t.slug}`}>
                <BookCover title={t} width={72} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={st.title} numberOfLines={2}>{t.title}</Text>
                  <Text style={st.author} numberOfLines={1}>{t.author}</Text>
                  {t.publisher || t.year ? <Text style={st.pub} numberOfLines={1}>{`${t.publisher}${t.year ? ` · ${t.year}` : ""}`}</Text> : null}
                  {t.summary ? <Text style={st.summary} numberOfLines={2}>{t.summary}</Text> : null}
                  <View style={st.pills}>
                    {(t.subjects ?? []).map((x) => <Badge key={x} label={x} />)}
                    {t.level ? <Badge label={t.level} /> : null}
                    {!t.may_read ? <Badge tone="warn" label="For subscribed schools" /> : null}
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  search: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: gutter, marginBottom: 16, paddingHorizontal: 12, height: 48,
    borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.input },
  input: { flex: 1, fontSize: 16, color: colors.text, height: 46 },
  list: { paddingHorizontal: gutter, gap: 12 },
  row: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  title: { color: colors.text, fontSize: 16, fontWeight: "700" },
  author: { color: colors.muted, fontSize: 14 },
  pub: { color: colors.subtle, fontSize: 12.5 },
  summary: { color: colors.muted, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
}));
