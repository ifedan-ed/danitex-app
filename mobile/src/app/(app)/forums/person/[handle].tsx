// A person in the forums (the website's /forums/people/:handle,
// web/src/forum/ProfilePage.tsx): their name, handle and since when,
// reputation (upvotes, and ten for each accepted answer), their threads,
// replies and the study groups this person may see them in. The "…" mutes
// them (their posts fold away in threads), blocks them (nothing they write
// is sent at all), undoes either, or reports their name to the moderators;
// none of it is told to them. Your own profile offers Change my name instead.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, ErrorBox, Group, Loading, Note, Row, SectionTitle, Stat, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { plainMath, plainTitle } from "@/features/shared/plainMath";
import { when } from "@/features/shared/when";
import { BottomSheet, ReportForm } from "@/features/learn/ForumParts";
import { quoteLine } from "@/features/learn/compose";

const ROLE = { owner: "Runs it", admin: "Admin", member: "Member" } as const;

export default function Person() {
  const handle = String(useLocalSearchParams<{ handle: string }>().handle ?? "");
  const qc = useQueryClient();
  const toast = useToast();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [sheet, setSheet] = useState<"menu" | "report" | null>(null);
  const p = useQuery({ queryKey: ["forums", "person", handle], queryFn: () => api.get("/api/v1/forums/people/{handle}", { params: { handle } }), enabled: !!handle });
  const block = useMutation({
    mutationFn: (kind: "mute" | "block" | null) => kind
      ? api.put("/api/v1/forums/people/{handle}/block", { kind }, { params: { handle } })
      : api.del("/api/v1/forums/people/{handle}/block", { params: { handle } }),
    onSuccess: (_, kind) => {
      setSheet(null);
      // Every list and thread is read again: what they wrote is folded, gone or back.
      qc.invalidateQueries({ queryKey: ["forums"] });
      toast(kind === "block" ? "Blocked. They are not told." : kind === "mute" ? "Muted. They are not told." : "Undone.");
    },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  const d = p.data;
  return (
    <Screen title={d?.name ?? "Profile"} refreshing={p.isRefetching} onRefresh={() => p.refetch()} testID="forum-person"
      right={d ? (d.me
        ? <Button small icon="edit" label="Change my name" onPress={() => router.push("/forums/settings")} style={{ marginRight: 8 }} />
        : <Pressable onPress={() => setSheet("menu")} hitSlop={8} style={st.more} accessibilityRole="button" accessibilityLabel={`Mute, block or report ${d.name}`} testID="person-more">
          <Icon name="more" size={22} color={colors.text} />
        </Pressable>) : undefined}>
      {p.isPending ? <Loading /> : p.error || !d ? <View style={{ paddingHorizontal: gutter }}><ErrorBox message={p.error?.message ?? "This profile could not be opened."} onRetry={() => p.refetch()} /></View> : (
        <>
          <View style={st.head}>
            <View style={[st.avatar, { backgroundColor: b.soft }]}><Text style={[st.initial, { color: b.primary }]}>{(d.name || "?").charAt(0).toUpperCase()}</Text></View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={text.h2}>{d.name}</Text>
              <Text style={text.small}>{`@${d.handle} · joined ${new Date(d.joined_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}`}</Text>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {d.team ? <Badge tone="warn" label="danitex team" /> : null}
                {d.my_block ? <Badge tone="warn" label={d.my_block === "block" ? "Blocked" : "Muted"} /> : null}
              </View>
            </View>
          </View>
          {d.my_block === "block" ? (
            // Nothing they wrote comes from the server while they are blocked.
            <View style={{ paddingHorizontal: gutter, gap: 10 }}>
              <Note text={`You blocked ${d.name}. Their posts, replies and threads are not shown to you, and nothing they write reaches your notifications.`} />
              <Button icon="speaker" label="Unblock" busy={block.isPending} onPress={() => block.mutate(null)} testID="person-unblock" />
            </View>
          ) : (
            <>
              <View style={st.stats}>
                <Stat value={d.reputation.score.toLocaleString("en-GB")} label="Reputation" tone={colors.goldInk} style={st.stat} />
                <Stat value={d.reputation.upvotes.toLocaleString("en-GB")} label="Upvotes" style={st.stat} />
                <Stat value={d.reputation.accepted.toLocaleString("en-GB")} label="Accepted answers" tone={colors.ok} style={st.stat} />
                <Stat value={d.reputation.posts.toLocaleString("en-GB")} label="Posts" style={st.stat} />
              </View>
              <SectionTitle title="Threads" />
              {(d.threads ?? []).length === 0 ? <Text style={[text.muted, st.none]}>No threads yet</Text> : (
                <Group>
                  {(d.threads ?? []).map((t, i, all) => (
                    <Row key={t.id} title={plainTitle(t.title)} last={i === all.length - 1} onPress={() => router.push(`/forums/thread/${t.id}`)} testID={`person-thread-${t.id}`}
                      sub={[t.is_question ? (t.answered ? "Answered" : "Question") : "", t.in_group ? "Group" : "", `${t.replies} repl${t.replies === 1 ? "y" : "ies"}`, `${t.score} vote${t.score === 1 ? "" : "s"}`, when(t.created_at)].filter(Boolean).join(" · ")} />
                  ))}
                </Group>
              )}
              <SectionTitle title="Replies" />
              {(d.replies ?? []).length === 0 ? <Text style={[text.muted, st.none]}>No replies yet</Text> : (
                <View style={{ paddingHorizontal: gutter, gap: 10 }}>
                  {(d.replies ?? []).map((r) => (
                    <Card key={r.post_id} onPress={() => router.push(`/forums/thread/${r.thread_id}?post=${r.post_id}`)} style={{ gap: 4 }} testID={`person-reply-${r.post_id}`}>
                      <Text style={st.replyTitle} numberOfLines={2}>{plainTitle(r.thread_title)}</Text>
                      <Text style={text.muted} numberOfLines={2}>{plainMath(quoteLine(r.excerpt, 120))}</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        {r.accepted ? <Badge tone="ok" label="Accepted" /> : null}
                        <Text style={text.small}>{`${r.score} vote${r.score === 1 ? "" : "s"} · ${when(r.created_at)}`}</Text>
                      </View>
                    </Card>
                  ))}
                </View>
              )}
              {(d.groups ?? []).length > 0 ? (
                <>
                  <SectionTitle title="Study groups" />
                  <Group>
                    {(d.groups ?? []).map((g, i, all) => (
                      <Row key={g.id} icon="users" title={g.name} sub={[g.visibility === "private" ? "Private" : "", ROLE[g.role] ?? g.role].filter(Boolean).join(" · ")}
                        last={i === all.length - 1} onPress={() => router.push(`/forums/group/${g.id}`)} />
                    ))}
                  </Group>
                </>
              ) : null}
            </>
          )}
          <BottomSheet open={sheet !== null} onClose={() => setSheet(null)}>
            {sheet === "menu" ? (
              <View style={{ gap: 10 }}>
                <Text style={text.h2}>{d.name}</Text>
                {d.my_block ? (
                  <Button icon="speaker" label={d.my_block === "block" ? "Unblock" : "Unmute"} busy={block.isPending} onPress={() => block.mutate(null)} testID="person-undo" />
                ) : (
                  <>
                    <Button icon="muted" label="Mute: fold their posts away" busy={block.isPending} onPress={() => block.mutate("mute")} testID="person-mute" />
                    <Button kind="danger" icon="ban" label="Block: stop seeing what they write" busy={block.isPending} onPress={() => block.mutate("block")} testID="person-block" />
                  </>
                )}
                {/* A name can be reported whatever else is done about its owner. */}
                <Button icon="flag" label="Report their name" onPress={() => setSheet("report")} testID="person-report" />
              </View>
            ) : sheet === "report" ? (
              <ReportForm title="Report this name" lead={`What is wrong with the name “${d.name}” (@${d.handle})? They are not told who reported it.`}
                send={(body) => api.post("/api/v1/forums/people/{handle}/report", body, { params: { handle: d.handle } })} onDone={() => setSheet(null)} />
            ) : null}
          </BottomSheet>
        </>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  more: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: 4 },
  head: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: gutter, paddingVertical: 8 },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 24, fontWeight: "800" },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: gutter, marginTop: 8 },
  stat: { flexBasis: "47%", flexGrow: 1 },
  none: { paddingHorizontal: gutter },
  replyTitle: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
}));
