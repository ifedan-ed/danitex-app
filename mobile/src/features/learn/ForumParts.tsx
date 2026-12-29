// Pieces of the forums shared by boards, study groups and threads: a
// thread's card in a list, and a post's own actions (edit or delete your
// own, and read an edited one's earlier versions; report anybody else's, or
// block its writer), each in a sheet from the bottom, as phones do.
import { useState, type ReactNode } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Modal } from "@/components/Modal";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import type { ForumPost, ForumThreadSummary } from "@/api/learn";
import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { Badge, Button, Card, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, palettes, useColors } from "@/lib/theme";
import { plainMath, plainTitle } from "@/features/shared/plainMath";
import { when } from "@/features/shared/when";
import { REPORT_REASONS, reportReady, type ReportReason } from "./forum";
import { ForumComposer } from "./ForumComposer";

/** Someone who wrote of hurting themselves is shown where to find help, as
 * the website's dialog does; the post stays private until a moderator reads it. */
export function showSupport(message: string | undefined) {
  if (message) Alert.alert("We are glad you said something", `${message}\n\nA moderator will read your post, and it stays private until they have.`, [{ text: "Thank you" }]);
}

/** A thread in a list; `place` names its board or group where the list
 * mixes them (search). */
export function ThreadCard({ t, place }: { t: ForumThreadSummary; place?: string }) {
  const st = useSt();
  const text = useText();
  return (
    <Card onPress={() => router.push(`/forums/thread/${t.id}`)} style={{ gap: 6 }} testID={`thread-${t.id}`}>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        {t.pinned ? <Badge tone="warn" label="Pinned" /> : null}
        {t.is_question ? <Badge tone={t.answered ? "ok" : "info"} label={t.answered ? "Answered" : "Question"} /> : null}
        {t.locked ? <Badge label="Locked" /> : null}
      </View>
      <Text style={st.title}>{plainTitle(t.title)}</Text>
      {t.excerpt ? <Text style={text.muted} numberOfLines={2}>{plainMath(t.excerpt)}</Text> : null}
      <Text style={text.small}>{`${t.author.name}${place ? ` in ${place}` : ""} · ${t.replies} repl${t.replies === 1 ? "y" : "ies"} · ${t.score} vote${t.score === 1 ? "" : "s"} · ${when(t.last_post_at)}`}</Text>
    </Card>
  );
}

type Step = "menu" | "edit" | "history" | "report" | "block" | null;

/** The "…" on a post: Edit and Delete for its author (never anybody
 * else's: a moderator hides, never rewrites, docs/forum.md), Earlier
 * versions of an edited post for its author (`history`: the server shows
 * them to its author and the moderators only), Report and Block for
 * everyone else (a post or a comment: both are posts here). Editing the
 * opening post may change the thread's title. */
export function PostActions({ p, threadId, title, history = false }: { p: ForumPost; threadId: number; title: string; history?: boolean }) {
  const [step, setStep] = useState<Step>(null);
  const colors = useColors();
  const st = useSt();
  const can = { edit: p.can_edit, delete: p.can_delete, history, report: !p.mine && p.state === "visible", block: !p.mine && !!p.author.handle };
  if (!can.edit && !can.delete && !can.history && !can.report && !can.block) return null;
  return (
    <>
      <Pressable onPress={() => setStep("menu")} accessibilityRole="button" accessibilityLabel="More for this post" hitSlop={10} testID={`post-more-${p.id}`}>
        <Icon name="more" size={20} color={colors.muted} />
      </Pressable>
      <Modal visible={!!step} transparent animationType="slide" onRequestClose={() => setStep(null)}>
        {/* The sheet rises from the bottom over a scrim that closes it;
            the keyboard pushes the whole sheet up while typing. */}
        <KeyboardRoom style={{ justifyContent: "flex-end" }}>
          <Pressable style={[StyleSheet.absoluteFill, st.scrim]} onPress={() => setStep(null)} accessibilityLabel="Close" />
          <SafeAreaView edges={["bottom", "left", "right"]} style={st.sheet}>
            {step === "menu" ? <Menu can={can} onPick={setStep} onDelete={() => setStep(null)} p={p} threadId={threadId} /> : null}
            {step === "edit" ? <EditPost p={p} threadId={threadId} title={title} onDone={() => setStep(null)} /> : null}
            {step === "history" ? <History p={p} /> : null}
            {step === "report" ? <ReportPost p={p} onDone={() => setStep(null)} /> : null}
            {step === "block" ? <BlockPerson p={p} onDone={() => setStep(null)} /> : null}
          </SafeAreaView>
        </KeyboardRoom>
      </Modal>
    </>
  );
}

function Menu({ can, onPick, onDelete, p, threadId }: {
  can: { edit: boolean; delete: boolean; history: boolean; report: boolean; block: boolean }; onPick: (s: Step) => void; onDelete: () => void; p: ForumPost; threadId: number;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const del = async () => {
    try {
      await api.del("/api/v1/forums/posts/{id}", { params: { id: p.id } });
      toast(p.opening ? "Thread deleted." : "Post deleted.");
      qc.invalidateQueries({ queryKey: ["forums"] });
      onDelete();
      if (p.opening) router.back();
    } catch (e) { toast((e as Error).message, { error: true }); }
  };
  return (
    <View style={{ gap: 10 }}>
      {can.edit ? <Button icon="edit" label={p.opening ? "Edit the thread" : "Edit your post"} onPress={() => onPick("edit")} /> : null}
      {can.history ? <Button icon="history" label="Earlier versions" onPress={() => onPick("history")} testID={`post-history-${p.id}`} /> : null}
      {can.delete ? (sure
        ? <Button kind="danger" icon="trash" label={p.opening ? "Delete the whole thread" : "Delete it"} onPress={del} testID={`post-delete-${threadId}`} />
        : <Button icon="trash" label="Delete" onPress={() => setSure(true)} />) : null}
      {can.report ? <Button icon="flag" label="Report this post" onPress={() => onPick("report")} /> : null}
      {can.block ? <Button icon="ban" label={`Block ${p.author.name}`} onPress={() => onPick("block")} testID={`post-block-${p.id}`} /> : null}
    </View>
  );
}

function EditPost({ p, threadId, title, onDone }: { p: ForumPost; threadId: number; title: string; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const st = useSt();
  const text = useText();
  const [body, setBody] = useState(p.body);
  const [head, setHead] = useState(title);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.put("/api/v1/forums/posts/{id}", { body: body.trim(), ...(p.opening ? { title: head.trim() } : {}) }, { params: { id: p.id } });
      // The same check as a new post may hold or hide an edit.
      if (r.hidden) toast("Hidden for now: our checker thinks it breaks the forum's rules. A moderator will look at it.");
      else if (r.held) toast("Saved. It is waiting for a moderator before others see it.");
      else toast("Saved.");
      showSupport((r as { support?: string }).support);
      qc.invalidateQueries({ queryKey: ["forums", "thread", threadId] });
      onDone();
    } catch (e) { toast((e as Error).message, { error: true }); }
    setBusy(false);
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
      <Text style={text.h2}>{p.opening ? "Edit the thread" : "Edit your post"}</Text>
      {p.opening ? <TextInput value={head} onChangeText={setHead} style={st.input} maxLength={200} accessibilityLabel="Title" /> : null}
      <ForumComposer value={body} onChange={setBody} label="Your post" testID="post-edit-body" />
      <Text style={text.small}>Others will see that it was edited.</Text>
      <Button kind="primary" label="Save" busy={busy} disabled={body.trim().length < 3 || (p.opening && head.trim().length < 3)} onPress={save} testID="post-edit-save" />
    </ScrollView>
  );
}

/** Every text an edited post has had, newest first (only its author and
 * the moderators are sent them). Shown as written, Markdown and all, as the
 * website shows them: the point is what changed, not how it looked. */
function History({ p }: { p: ForumPost }) {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const h = useQuery({ queryKey: ["forums", "history", p.id], queryFn: () => api.get("/api/v1/forums/posts/{id}/history", { params: { id: p.id } }) });
  return (
    <ScrollView contentContainerStyle={{ gap: 12 }} testID="post-history">
      <Text style={text.h2}>Earlier versions</Text>
      {h.isPending ? <Text style={text.muted}>Loading…</Text> : h.error ? <Text style={text.muted}>{h.error.message}</Text> : (h.data ?? []).map((v) => (
        <View key={v.version} style={st.version}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Badge label={`Version ${v.version}`} />
            <Text style={text.small}>{when(v.at)}</Text>
          </View>
          {v.title ? <Text style={{ color: colors.text, fontWeight: "700" }}>{v.title}</Text> : null}
          <Text style={st.versionBody} selectable>{v.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function ReportPost({ p, onDone }: { p: ForumPost; onDone: () => void }) {
  return <ReportForm title="Report this post" lead={`What is wrong with ${p.author.name}'s post? They are not told who reported it.`}
    send={(body) => api.post("/api/v1/forums/posts/{id}/report", body, { params: { id: p.id } })} onDone={onDone} />;
}

/** A report to the moderators: the reasons, a note ("Something else" needs
 * one), and the thanks. Shared by a post's sheet and a group's; the caller
 * says what is reported and where it is sent. */
export function ReportForm({ title, lead, send, onDone }: {
  title: string; lead: string; send: (body: { reason: ReportReason; note?: string }) => Promise<unknown>; onDone: () => void;
}) {
  const toast = useToast();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await send({ reason, ...(note.trim() ? { note: note.trim() } : {}) });
      // The author is never told who reported them (docs/forum.md).
      toast("Thanks. A moderator will look at it.");
      onDone();
    } catch (e) { toast((e as Error).message, { error: true }); }
    setBusy(false);
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
      <Text style={text.h2}>{title}</Text>
      <Text style={text.muted}>{lead}</Text>
      {REPORT_REASONS.map(([r, label]) => (
        <Pressable key={r} onPress={() => setReason(r)} style={[st.reason, reason === r && { borderColor: b.primary, backgroundColor: b.soft }]}
          accessibilityRole="radio" accessibilityState={{ checked: reason === r }}>
          <Text style={{ color: reason === r ? b.primary : colors.text, fontSize: 15.5, fontWeight: "600" }}>{label}</Text>
        </Pressable>
      ))}
      {reason ? <TextInput value={note} onChangeText={setNote} placeholder={reason === "other" ? "Say what is wrong" : "Anything to add (optional)"}
        placeholderTextColor={colors.subtle} style={st.input} maxLength={500} multiline /> : null}
      <Button kind="primary" icon="flag" label="Send the report" busy={busy} disabled={!reportReady(reason, note)} onPress={go} testID="report-send" />
    </ScrollView>
  );
}

/** A sheet from the bottom holding children, as the post's own sheet is. */
export function BottomSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const st = useSt();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardRoom style={{ justifyContent: "flex-end" }}>
        <Pressable style={[StyleSheet.absoluteFill, st.scrim]} onPress={onClose} accessibilityLabel="Close" />
        <SafeAreaView edges={["bottom", "left", "right"]} style={st.sheet}>{children}</SafeAreaView>
      </KeyboardRoom>
    </Modal>
  );
}

/** Blocking a post's writer: said plainly first, since it hides a person
 * and not just this post. The server then leaves everything they wrote out
 * of what this account is sent (docs/forum.md), so every list is read
 * again; a blocked person's own thread is left, as it is no longer listed. */
function BlockPerson({ p, onDone }: { p: ForumPost; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const text = useText();
  const [busy, setBusy] = useState(false);
  const block = async () => {
    setBusy(true);
    try {
      await api.put("/api/v1/forums/people/{handle}/block", { kind: "block" }, { params: { handle: p.author.handle } });
      toast(`${p.author.name} is blocked.`);
      qc.invalidateQueries({ queryKey: ["forums"] });
      onDone();
      if (p.opening) router.back();
    } catch (e) { toast((e as Error).message, { error: true }); }
    setBusy(false);
  };
  return (
    <View style={{ gap: 10 }}>
      <Text style={text.h2}>{`Block ${p.author.name}?`}</Text>
      <Text style={text.muted}>
        You will no longer see their posts, replies or threads in the forums and study groups, and nothing they write will reach your notifications. They are not told.
      </Text>
      <Text style={text.muted}>You can undo this at any time in Account, under Blocked people.</Text>
      <Button kind="danger" icon="ban" label="Block" busy={busy} onPress={block} testID="block-confirm" />
      <Button label="Cancel" onPress={onDone} />
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  title: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  // Light keeps the value these sheets always had; dark takes the theme's.
  scrim: { backgroundColor: colors === palettes.light ? "rgba(10,22,16,0.45)" : colors.scrim },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: gutter, paddingTop: 20, maxHeight: "85%" },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  version: { gap: 6, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  versionBody: { color: colors.text, fontSize: 14.5, lineHeight: 21, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) },
  reason: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
}));
