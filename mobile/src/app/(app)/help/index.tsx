// Help: Ike (the help centre's assistant) and the articles, by
// collection and by search (docs/help-centre.md). As on the website's help
// home (web/src/help/HelpHome.tsx), each collection is listed with its line
// and how many articles it holds, and opens on its own page
// (help/collection/[slug].tsx). The help centre is
// danitex's own; on a school's address the API serves the same articles.
// A demo session (the School app's "Try the demo") has the articles only:
// the API offers the demo's shared account no Ike in the app
// (help/ask.tsx).
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, Empty, ErrorBox, Group, Loading, Row, useText } from "@/components/ui";
import { useSession } from "@/lib/session";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { collectionIcon } from "@/features/shared/help";

export default function Help() {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const { demo } = useSession();
  const library = useQuery({ queryKey: ["help", "library"], queryFn: () => api.get("/api/v1/help/library"), staleTime: 30 * 60_000 });
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), 300); return () => clearTimeout(t); }, [typed]);
  const search = useQuery({ queryKey: ["help", "search", q], queryFn: () => api.get("/api/v1/help/search", { query: { q } }), enabled: q.length >= 2,
    // The last answers stay while the next are asked: no spinner per pause in typing.
    placeholderData: keepPreviousData });
  return (
    <Screen title="Help">
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        {demo ? null : <Button kind="primary" icon="sparkles" label="Ike" onPress={() => router.push("/help/ask")} testID="help-ask" />}
        <View style={st.search}>
          <Icon name="search" size={20} color={colors.subtle} />
          <TextInput value={typed} onChangeText={setTyped} placeholder="Search the help articles" placeholderTextColor={colors.subtle}
            style={st.input} autoCorrect={false} returnKeyType="search" accessibilityLabel="Search the help articles" />
        </View>
      </View>
      {q.length >= 2 ? (
        search.isPending ? <Loading /> : (search.data ?? []).length === 0 ? <Empty icon="search" title={`Nothing matches “${q}”`} text={demo ? "Try other words." : "Ike instead: it reads every article for you."} /> : (
          <Group style={{ marginTop: 16 }}>
            {(search.data ?? []).map((a, i, all) => <Row key={a.slug} icon="doc" title={a.title} sub={a.summary} last={i === all.length - 1} onPress={() => router.push(`/help/article/${a.slug}`)} />)}
          </Group>
        )
      ) : library.isPending ? <Loading /> : library.error ? <ErrorBox message={library.error.message} onRetry={() => library.refetch()} /> : (
        <Group style={{ marginTop: 16 }}>
          {(library.data?.collections ?? []).map((c, i, all) => (
            <Row key={c.slug} icon={collectionIcon(c.icon)} title={c.title} sub={c.blurb} last={i === all.length - 1}
              right={<Text style={text.small}>{(c.articles ?? []).length}</Text>}
              onPress={() => router.push(`/help/collection/${c.slug}`)} testID={`help-collection-${c.slug}`} />
          ))}
        </Group>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  search: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.input },
  input: { flex: 1, fontSize: 16, color: colors.text, height: 46 },
}));
