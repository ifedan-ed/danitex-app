// Study groups (docs/forum.md, Study groups): the groups this person is in,
// then every listed group with a search, each with its subjects and size;
// joining a private group by the invite code a friend gave (shown before it
// is joined, features/learn/ForumJoinCode); starting one. A page at a time,
// as the website's list, so a long list is never cut at its first page.
// Opened on My groups, or on Find a group by ?show=all (the Forums page's
// "Find a group" button: it opened My groups, the APK test, 2026-11-17).
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import type { components } from "@/api/schema";
import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Empty, ErrorBox, Loading, Segmented, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { JoinByCode } from "@/features/learn/ForumJoinCode";
import { pagesOf } from "@/features/learn/ForumThreads";
import { useDebounced } from "@/lib/useDebounced";

type Group = components["schemas"]["ForumGroupSummary"];

export default function Groups() {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const [which, setWhich] = useState<"mine" | "all">(show === "all" ? "all" : "mine");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  // Asked when typing pauses, and the last list kept meanwhile, rather than
  // a request and a spinner per letter.
  const asked = useDebounced(q);
  const list = useQuery({
    queryKey: ["forums", "groups", which, asked, page],
    queryFn: () => api.get("/api/v1/forums/groups", { query: which === "mine" ? { mine: true, page } : { q: asked || undefined, page } }),
    placeholderData: keepPreviousData,
  });
  const groups = list.data?.groups ?? [];
  const pages = list.data ? pagesOf(list.data.total, list.data.page_size) : 1;
  return (
    <Screen title="Study groups" refreshing={list.isRefetching} onRefresh={() => list.refetch()}
      right={<Button small kind="primary" icon="plus" label="Start one" onPress={() => router.push("/forums/group-new")} style={{ marginRight: 8 }} />}>
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        <Segmented value={which} options={[["mine", "My groups"], ["all", "Find a group"]]} onChange={(w) => { setWhich(w); setPage(1); }} />
        {which === "all" ? (
          <TextInput value={q} onChangeText={(t) => { setQ(t); setPage(1); }} placeholder="Search groups by name" placeholderTextColor={colors.subtle} style={st.input} accessibilityLabel="Search groups" />
        ) : <JoinByCode />}
        {/* "No group matches" only answers a search: with the box empty
            and no open group yet, nothing was asked, so nothing is said. */}
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={list.error.message} onRetry={() => list.refetch()} /> : groups.length === 0 ? (
          which === "all" && !asked ? null : <Empty icon="users" title={which === "mine" ? "You're in no study group yet" : "No group matches"}
            text={which === "mine" ? "Find one to join, or start your own with friends." : undefined} />
        ) : groups.map((g) => <GroupCard key={g.id} g={g} />)}
        {pages > 1 ? (
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <Button small label="Back" icon="left" disabled={page <= 1} onPress={() => setPage(page - 1)} style={{ flex: 1 }} testID="groups-back" />
            <Text style={text.small}>{`${page} of ${pages}`}</Text>
            <Button small label="More" disabled={page >= pages} onPress={() => setPage(page + 1)} style={{ flex: 1 }} testID="groups-more" />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

function GroupCard({ g }: { g: Group }) {
  const st = useSt();
  const text = useText();
  return (
    <Card onPress={() => router.push(`/forums/group/${g.id}`)} style={{ gap: 6 }} testID={`group-${g.id}`}>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        <Badge tone={g.visibility === "public" ? "info" : "neutral"} label={g.visibility === "public" ? "Public" : "Private"} />
        {g.my_status === "active" ? <Badge tone="ok" label={g.my_role === "owner" ? "Yours" : "Member"} /> : null}
        {g.my_status === "requested" ? <Badge tone="warn" label="Asked to join" /> : null}
      </View>
      <Text style={st.name}>{g.name}</Text>
      {g.description ? <Text style={text.muted} numberOfLines={2}>{g.description}</Text> : null}
      <Text style={text.small}>{[`${g.members} of ${g.max_members} members`, ...(g.subjects ?? []).map((s) => s.name)].join(" · ")}</Text>
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 46, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  name: { color: colors.text, fontSize: 17, fontWeight: "700" },
}));
