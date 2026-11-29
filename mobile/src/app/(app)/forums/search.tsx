// Search the forums (web/src/forum/SearchPage.tsx): every board and the
// study groups this person may read, best match first, a page at a time.
// Private groups they are not in are never searched (the API's rule).
// Asked when typing pauses; the last results stay while the next come, so
// the list does not blink, and the box keeps the keyboard throughout.
import { useCallback, useState } from "react";
import { FlatList, Text, TextInput, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { ForumThreadSummary } from "@/api/learn";
import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, Empty, ErrorBox, Loading, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useDebounced } from "@/lib/useDebounced";
import { ThreadCard } from "@/features/learn/ForumParts";

export default function ForumSearch() {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [typed, setTyped] = useState("");
  const q = useDebounced(typed);
  const [page, setPage] = useState(1);
  const ready = q.length >= 2;
  const found = useQuery({
    queryKey: ["forums", "search", q, page], enabled: ready, placeholderData: keepPreviousData,
    queryFn: () => api.get("/api/v1/forums/search", { query: { q, page } }),
  });
  const d = ready ? found.data : undefined;
  const pages = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.page_size))) : 1;
  // Each result says where it is (the board, or the study group), as the
  // website's results do: a search spans every board and group.
  const boards = d?.boards, groups = d?.groups;
  const renderThread = useCallback(({ item }: { item: ForumThreadSummary }) => {
    const place = item.board_id ? boards?.[String(item.board_id)] : item.group_id ? groups?.[String(item.group_id)] : undefined;
    return <View style={st.item}><ThreadCard t={item} place={place} /></View>;
  }, [boards, groups, st]);
  const head = (
    <View style={{ gap: 10, paddingBottom: 12 }}>
      <View style={st.search}>
        <Icon name="search" size={20} color={colors.subtle} />
        <TextInput value={typed} onChangeText={(t) => { setTyped(t); setPage(1); }} placeholder="Search the forums" placeholderTextColor={colors.subtle}
          style={st.input} returnKeyType="search" autoCorrect={false} autoFocus accessibilityLabel="Search the forums" testID="forum-search-box" />
      </View>
      {d ? <Text style={[text.small, { paddingHorizontal: gutter }]}>{`${d.total} thread${d.total === 1 ? "" : "s"}, best match first`}</Text> : null}
    </View>
  );
  const empty = !ready ? null : found.isPending ? <Loading /> : found.error ? <ErrorBox message={found.error.message} onRetry={() => found.refetch()} />
    : <Empty icon="search" title={`Nothing matches “${q}”`} text="Try fewer or other words." />;
  return (
    <Screen title="Search" scroll={false}>
      <FlatList data={d?.threads ?? []} keyExtractor={(t) => String(t.id)} renderItem={renderThread} ListHeaderComponent={head} ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 40 }}
        ListFooterComponent={pages > 1 ? (
          <View style={st.pager}>
            <Button small label="Back" icon="left" disabled={page <= 1} onPress={() => setPage(page - 1)} style={{ flex: 1 }} />
            <Text style={text.small}>{`${page} of ${pages}`}</Text>
            <Button small label="More" disabled={page >= pages} onPress={() => setPage(page + 1)} style={{ flex: 1 }} testID="forum-search-more" />
          </View>
        ) : null} />
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  search: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: gutter, paddingHorizontal: 12, height: 48,
    borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.input },
  input: { flex: 1, fontSize: 16, color: colors.text, height: 46 },
  item: { paddingHorizontal: gutter, paddingBottom: 12 },
  pager: { flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: gutter, paddingTop: 4 },
}));
