// The forums' boards (docs/forum.md): one per subject, the exam boards and
// the general ones, each with its number of threads and when it was last
// written in; Study groups, Search, Notifications (with how many are
// unread) and your forum name at the top, as the website's forum menu has
// them; your profile, a ban's end and reason, and up to five of your study
// groups, as the website's side column. Moderation stays on the website.
import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Empty, ErrorBox, Group, Loading, Note, Row, SectionTitle } from "@/components/ui";
import { gutter } from "@/lib/theme";
import { when } from "@/features/shared/when";
import { banLine } from "../../../../../web/src/forum/rules";

const KINDS: [string, string][] = [["subject", "Subjects"], ["exam", "Exams"], ["general", "General"]];

export default function Forums() {
  const boards = useQuery({ queryKey: ["forums", "boards"], queryFn: () => api.get("/api/v1/forums/boards") });
  const me = useQuery({ queryKey: ["forums", "me"], queryFn: () => api.get("/api/v1/forums/me") });
  const live = (boards.data ?? []).filter((b) => !b.archived);
  const mine = useQuery({ queryKey: ["forums", "groups", "mine", "home"], queryFn: () => api.get("/api/v1/forums/groups", { query: { mine: true } }) });
  const unread = me.data?.unread ?? 0;
  const groups = (mine.data?.groups ?? []).slice(0, 5);
  return (
    <Screen title="Forums" refreshing={boards.isRefetching} onRefresh={() => { boards.refetch(); me.refetch(); mine.refetch(); }}>
      {me.data?.ban ? <View style={{ paddingHorizontal: gutter, marginBottom: 8 }}><Note tone="warn" text={banLine(me.data.ban)} /></View> : null}
      <Group style={{ marginTop: 4 }}>
        <Row icon="search" title="Search the forums" onPress={() => router.push("/forums/search")} testID="forum-search" />
        <Row icon="bell" title="Notifications" right={unread ? <Badge tone="brand" label={String(unread)} /> : undefined}
          onPress={() => router.push("/forums/notifications")} testID="forum-notifications" />
        <Row icon="users" title="Study groups" onPress={() => router.push("/forums/groups")} testID="forum-groups" />
        <Row icon="user" title="My profile" sub={me.data ? `${me.data.display_name} · @${me.data.handle}` : undefined}
          onPress={() => me.data && router.push(`/forums/person/${me.data.handle}`)} testID="forum-profile" />
        <Row icon="gear" title="Name and blocks" last onPress={() => router.push("/forums/settings")} testID="forum-name-row" />
      </Group>
      <SectionTitle title="Your study groups" right={<Button small icon="plus" label="New" onPress={() => router.push("/forums/group-new")} testID="forum-group-new" />} />
      {mine.isPending ? null : groups.length === 0 ? (
        <View style={{ paddingHorizontal: gutter, marginBottom: 8 }}>
          <Button small kind="outline" label="Find a group" onPress={() => router.push("/forums/groups?show=all")} style={{ alignSelf: "flex-start" }} testID="forum-find-group" />
        </View>
      ) : (
        <Group>
          {groups.map((g, i) => (
            <Row key={g.id} icon={g.visibility === "private" ? "lock" : "users"} title={g.name} last={i === groups.length - 1}
              sub={g.my_status === "requested" ? "Asked to join" : `${g.members} member${g.members === 1 ? "" : "s"}`}
              onPress={() => router.push(`/forums/group/${g.id}`)} testID={`home-group-${g.id}`} />
          ))}
        </Group>
      )}
      {boards.isPending ? <Loading /> : boards.error ? <ErrorBox message={boards.error.message} onRetry={() => boards.refetch()} /> : live.length === 0 ? (
        <Empty icon="forum" title="No boards yet" />
      ) : KINDS.map(([kind, title]) => {
        const list = live.filter((b) => b.kind === kind);
        if (!list.length) return null;
        return (
          <View key={kind}>
            <SectionTitle title={title} />
            <Group>
            {list.map((b, i) => (
              <Row key={b.id} icon="forum" title={b.name} last={i === list.length - 1}
                sub={`${b.threads} thread${b.threads === 1 ? "" : "s"}${b.last_post_at ? ` · ${when(b.last_post_at)}` : ""}`}
                onPress={() => router.push(`/forums/board/${b.slug}`)} testID={`board-${b.slug}`} />
            ))}
            </Group>
          </View>
        );
      })}
    </Screen>
  );
}
