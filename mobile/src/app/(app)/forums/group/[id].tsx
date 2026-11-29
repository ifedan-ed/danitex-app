// One study group (the website's /forums/groups/:id,
// web/src/forum/GroupPage.tsx): what it is for, its goal and schedule
// (Markdown), who runs it, and its threads (to members, and to anyone for a
// public group), with the one thing this person can do: join, ask to join,
// withdraw a request, or leave (features/learn/forum groupAction).
//
// Its owner and admins run it from here, as on the website: change it (the
// form at /forums/group-new?id=), let people who asked in or decline them,
// and see the invite code, copy or share it, or make a new one. The owner
// also makes admins and plain members, hands the group over, removes
// anyone, and closes the group; an admin removes plain members
// (features/learn/forum memberActions; the server checks each again).
// Members are listed for anyone who may see the group, each opening their
// profile. Anyone who does not run it may report it to the moderators.
import { useState } from "react";
import { Alert, Platform, Pressable, Share, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import type { components } from "@/api/schema";
import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, ErrorBox, Loading, Note, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { codeShown, groupAction, inviteLink, memberActions, type MemberAction } from "@/features/learn/forum";
import { PLATFORM_HOST } from "@/lib/config";
import { BottomSheet, ReportForm } from "@/features/learn/ForumParts";
import { ForumThreads, useThreadPlace } from "@/features/learn/ForumThreads";
import { JoinByCode } from "@/features/learn/ForumJoinCode";
import { useBottomRoom } from "@/lib/bottomRoom";

type Group = components["schemas"]["ForumGroupDetail"];
type Member = components["schemas"]["ForumGroupMember"];

/** Asks before something that cannot be taken back (on the web build, a
 * confirm box; the phones' own alert elsewhere). */
function sure(title: string, message: string | undefined, yes: string, go: () => void) {
  if (Platform.OS === "web") { if (globalThis.confirm?.(`${title}${message ? `\n\n${message}` : ""}`) ?? true) go(); return; }
  Alert.alert(title, message, [{ text: "Cancel", style: "cancel" }, { text: yes, style: "destructive", onPress: go }]);
}

export default function GroupScreen() {
  const text = useText();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const footBottom = useBottomRoom(24);
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const qc = useQueryClient();
  const toast = useToast();
  const g = useQuery({ queryKey: ["forums", "group", id], queryFn: () => api.get("/api/v1/forums/groups/{id}", { params: { id } }) });
  // The group's discussion sorts and pages as a board's (the website's
  // ThreadsPanel); it used to stop at the first page in the default order.
  const place = useThreadPlace();
  const threads = useQuery({
    queryKey: ["forums", "group", id, "threads", place.sort, place.page], placeholderData: keepPreviousData,
    queryFn: () => api.get("/api/v1/forums/groups/{id}/threads", { params: { id }, query: { sort: place.sort, page: place.page } }),
    enabled: !!g.data?.can_see,
  });
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"report" | Member | null>(null);
  const d = g.data;
  const act = d ? groupAction(d) : null;

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast(done);
      qc.invalidateQueries({ queryKey: ["forums", "group", id] });
      qc.invalidateQueries({ queryKey: ["forums", "groups"] });
    } catch (e) { toast((e as Error).message, { error: true }); }
    setBusy(false);
  };
  const join = () => run(() => api.post("/api/v1/forums/groups/{id}/join", undefined, { params: { id } }),
    d?.visibility === "public" ? "You're in." : "Asked. The group's owner will decide.");
  // Leaving is also how a request is taken back (the website's Withdraw request).
  const withdraw = () => run(() => api.post("/api/v1/forums/groups/{id}/leave", undefined, { params: { id } }), "Request withdrawn.");
  const leave = () => sure("Leave this group?", d?.visibility === "private" ? "To come back you'll need its invite code or to ask again." : undefined, "Leave",
    () => run(() => api.post("/api/v1/forums/groups/{id}/leave", undefined, { params: { id } }), "You've left the group."));
  const close = () => sure("Close this group?", "Its threads and members go for everyone. This cannot be undone.", "Close the group", async () => {
    try {
      await api.del("/api/v1/forums/groups/{id}", { params: { id } });
      toast("The group is closed.");
      qc.invalidateQueries({ queryKey: ["forums", "groups"] });
      router.back();
    } catch (e) { toast((e as Error).message, { error: true }); }
  });

  const full = !!d && d.members >= d.max_members;
  return (
    <Screen title="Study group" refreshing={g.isRefetching} onRefresh={() => { g.refetch(); threads.refetch(); }}
      right={d && (d.manage || d.moderate) ? <Button small icon="edit" label="Change" onPress={() => router.push({ pathname: "/forums/group-new", params: { id: String(id) } })} style={{ marginRight: 8 }} testID="group-edit" /> : undefined}
      footer={d?.can_see && d.my_status === "active" ? (
        <View style={{ padding: gutter, paddingBottom: footBottom }}>
          <Button kind="primary" icon="plus" label="New thread in the group" onPress={() => router.push({ pathname: "/forums/new", params: { group: String(id) } })} />
        </View>
      ) : null}>
      {g.isPending ? <Loading /> : g.error || !d ? <ErrorBox message={g.error?.message ?? "This group could not be opened."} onRetry={() => g.refetch()} /> : (
        <View style={{ paddingHorizontal: gutter, gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            <Badge tone={d.visibility === "public" ? "info" : "neutral"} label={d.visibility === "public" ? "Public" : "Private"} />
            {d.my_role === "owner" ? <Badge tone="warn" label="You run it" /> : d.my_role === "admin" ? <Badge tone="info" label="Admin" /> : null}
            {(d.subjects ?? []).map((s) => <Badge key={s.id} tone="brand" label={s.name} />)}
          </View>
          <Text style={text.h1}>{d.name}</Text>
          {d.description ? <Text style={text.muted}>{d.description}</Text> : null}
          <Text style={text.small}>{`Run by ${d.owner.name} · ${d.members} of ${d.max_members} members · ${d.threads} thread${d.threads === 1 ? "" : "s"}`}</Text>
          {act === "join" || act === "ask" ? (
            <Button kind="primary" icon="users" label={full ? "Group is full" : act === "join" ? "Join the group" : "Ask to join"} busy={busy} disabled={full} onPress={join} testID="group-join" />
          ) : null}
          {act === "requested" ? (
            <>
              <Note text="You've asked to join. The owner or an admin will let you in." />
              <Button icon="x" label="Withdraw request" busy={busy} onPress={withdraw} testID="group-withdraw" />
            </>
          ) : null}
          {act === "leave" ? <Button icon="exit" label="Leave the group" busy={busy} onPress={leave} testID="group-leave" /> : null}
          {d.manage && d.invite_code ? <InviteCard g={d} onNew={() => run(() => api.post("/api/v1/forums/groups/{id}/invite-code", undefined, { params: { id } }), "A new code is made. The old one no longer works.")} /> : null}
          {d.can_see && d.goal_note ? (
            <Card style={{ gap: 6 }}>
              <Text style={text.label}>Goal and schedule</Text>
              <MathText text={d.goal_note} />
            </Card>
          ) : null}
          {d.can_see ? <Members g={d} busy={busy} run={run} onManage={(m) => setSheet(m)} /> : null}
          {d.can_see ? (
            <>
              <Text style={[text.h2, { marginTop: 12 }]}>Threads</Text>
              <ForumThreads list={threads.data} pending={threads.isPending} error={threads.error} onRetry={() => threads.refetch()} place={place}
                emptyText={d.my_status === "active" ? "Start the first one." : undefined} />
            </>
          ) : (
            <>
              <Note text="This group's threads are for its members." />
              {/* Someone given the invite code joins with it here, as the
                  website's "I have a code" (it shows the group first). */}
              {d.my_status !== "requested" ? <JoinByCode /> : null}
            </>
          )}
          {!d.manage ? <Button icon="flag" label="Report this group" onPress={() => setSheet("report")} style={{ marginTop: 16 }} testID="group-report" /> : null}
          {d.my_role === "owner" || d.moderate ? <Button kind="danger" icon="trash" label="Close the group" onPress={close} style={{ marginTop: d.manage ? 16 : 0 }} testID="group-close" /> : null}
          <BottomSheet open={sheet !== null} onClose={() => setSheet(null)}>
            {sheet === "report" ? (
              <ReportForm title="Report this group" lead={`What is wrong with “${d.name}”, its description or its goal? Its owner is not told who reported it.`}
                send={(body) => api.post("/api/v1/forums/groups/{id}/report", body, { params: { id } })} onDone={() => setSheet(null)} />
            ) : sheet ? <ManageMember g={d} m={sheet} onDone={() => setSheet(null)} run={run} /> : null}
          </BottomSheet>
        </View>
      )}
    </Screen>
  );
}

/** Those asking to join (for its owner and admins: let in or decline),
 * then the members, each opening their profile; a member this person may
 * manage has a "…" for it. */
function Members({ g, busy, run, onManage }: { g: Group; busy: boolean; run: (fn: () => Promise<unknown>, done: string) => void; onManage: (m: Member) => void }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const list = g.member_list ?? [];
  const asking = g.manage ? list.filter((m) => m.status === "requested") : [];
  const members = list.filter((m) => m.status === "active");
  if (!asking.length && !members.length) return null;
  return (
    <>
      {asking.length > 0 ? (
        <>
          <Text style={[text.h2, { marginTop: 12 }]}>{`Asking to join (${asking.length})`}</Text>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {asking.map((m, i) => (
              <View key={m.user_id} style={[st.member, i < asking.length - 1 && st.line]} testID={`asking-${m.user_id}`}>
                <Person m={m} />
                <Button small kind="primary" icon="check" label="Let in" busy={busy} onPress={() => run(() => api.post("/api/v1/forums/groups/{id}/members/{user_id}/approve", undefined, { params: { id: g.id, user_id: m.user_id } }), `${m.name} is in.`)} testID={`approve-${m.user_id}`} />
                <Pressable onPress={() => run(() => api.del("/api/v1/forums/groups/{id}/members/{user_id}", { params: { id: g.id, user_id: m.user_id } }), "Declined.")}
                  style={st.icon} accessibilityRole="button" accessibilityLabel={`Decline ${m.name}`} hitSlop={6} testID={`decline-${m.user_id}`}>
                  <Icon name="x" size={20} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Text style={[text.h2, { marginTop: 12 }]}>{`Members (${members.length})`}</Text>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {members.map((m, i) => {
          const can = memberActions(g, m).length > 0;
          return (
            <View key={m.user_id} style={[st.member, i < members.length - 1 && st.line]} testID={`member-${m.user_id}`}>
              <Person m={m} />
              {m.role === "owner" ? <Badge tone="warn" label="Owner" /> : m.role === "admin" ? <Badge tone="info" label="Admin" /> : null}
              {can ? (
                <Pressable onPress={() => onManage(m)} style={st.icon} accessibilityRole="button" accessibilityLabel={`Manage ${m.name}`} hitSlop={6} testID={`manage-${m.user_id}`}>
                  <Icon name="more" size={20} color={b.primary} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </Card>
    </>
  );
}

function Person({ m }: { m: Member }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  return (
    <Pressable onPress={() => router.push(`/forums/person/${m.handle}`)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }} accessibilityRole="link">
      <View style={[st.avatar, { backgroundColor: b.soft }]}><Text style={{ color: b.primary, fontWeight: "800" }}>{(m.name || "?").charAt(0).toUpperCase()}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: "700" }} numberOfLines={1}>{m.name}</Text>
        <Text style={text.small} numberOfLines={1}>{`@${m.handle}`}</Text>
      </View>
    </Pressable>
  );
}

const LABEL: Record<MemberAction, string> = {
  admin: "Make an admin", member: "Make a plain member", owner: "Hand the group to them", remove: "Remove from the group",
};

/** What this person may do to one member, in a sheet; handing the group
 * over and removing someone ask first. */
function ManageMember({ g, m, onDone, run }: { g: Group; m: Member; onDone: () => void; run: (fn: () => Promise<unknown>, done: string) => Promise<void> | void }) {
  const text = useText();
  const p = { id: g.id, user_id: m.user_id };
  const go = async (a: MemberAction) => {
    const role = (r: "owner" | "admin" | "member", done: string) => run(() => api.put("/api/v1/forums/groups/{id}/members/{user_id}/role", { role: r }, { params: p }), done);
    onDone();
    if (a === "admin") await role("admin", `${m.name} is an admin.`);
    if (a === "member") await role("member", `${m.name} is a plain member.`);
    if (a === "owner") sure(`Hand the group to ${m.name}?`, "They will run it, and you will be an admin.", "Hand it over", () => role("owner", `${m.name} runs the group now.`));
    if (a === "remove") sure(`Remove ${m.name}?`, undefined, "Remove", () => run(() => api.del("/api/v1/forums/groups/{id}/members/{user_id}", { params: p }), `${m.name} is removed.`));
  };
  return (
    <View style={{ gap: 10 }}>
      <Text style={text.h2}>{m.name}</Text>
      {memberActions(g, m).map((a) => (
        <Button key={a} kind={a === "remove" ? "danger" : "quiet"} icon={a === "remove" ? "trash" : a === "owner" ? "key" : a === "admin" ? "shield" : "users"}
          label={LABEL[a]} onPress={() => go(a)} testID={`member-${a}`} />
      ))}
    </View>
  );
}

/** The invite code, for its owner and admins: anyone with it joins at once
 * until a new one is made. Copy, or share it with the phone's own sheet. */
function InviteCard({ g, onNew }: { g: Group; onNew: () => void }) {
  const toast = useToast();
  const st = useSt();
  const text = useText();
  const shown = codeShown(g.invite_code ?? "");
  const copy = async () => {
    try { await Clipboard.setStringAsync(shown); toast("Code copied."); } catch { toast(shown); }
  };
  return (
    <Card style={{ gap: 10 }} testID="group-invite">
      <Text style={text.label}>Invite code</Text>
      <Text style={st.code} selectable>{shown}</Text>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Button small icon="copy" label="Copy" onPress={copy} />
        {Platform.OS !== "web" ? <Button small icon="send" label="Share" onPress={() => Share.share({ message: `Join “${g.name}” on danitex: ${inviteLink(PLATFORM_HOST, g.invite_code ?? "")} (invite code ${shown})` }).catch(() => {})} /> : null}
        <Button small icon="refresh" label="New code" onPress={() => sure("Make a new code?", "The old code stops working.", "New code", onNew)} testID="group-new-code" />
      </View>
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  member: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  icon: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  code: { color: colors.text, fontSize: 24, fontWeight: "800", letterSpacing: 2, fontVariant: ["tabular-nums"] },
}));
