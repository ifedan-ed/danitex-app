// The school's mailbox in danitex School (docs/webmail.md): the school's own
// address, <slug>@danitex.org, for its admins and the staff they let in.
// The API decides who may (GET /webmail answers 200 only to them), so the
// app shows Mail exactly when it answers.
//
//   MailRow      the entry in More, with the Inbox's unread count
//   MailBox      a folder's messages, search, the quota and "Mailbox full"
//   MailRead     one message: its body (MailBody), files, deliveries, actions
//   MailCompose  a new message, a reply, a reply to all, a forward
//
// The rules are mail.ts's; the calls are api/webmail.ts's.
import { useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { Alert, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { mailApi, type Folder, type ListFolder, type MailItem } from "@/api/webmail";
import { Icon, type IconName } from "@/components/Icon";
import { ReadingText } from "@/components/ReadingText";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Badge, Button, Chip, Empty, ErrorBox, Group, Loading, Note, Row, SectionTitle, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useDebounced } from "@/lib/useDebounced";
import { downloadAndShare } from "@/features/shared/download";
import { useBottomRoom } from "@/lib/bottomRoom";
import { whenShort } from "./calendar";
import { errText } from "./hooks";
import {
  addressOf, bytes, draftProblem, folderName, folders, forwardDraft, movesFor, quotaLine, replyDraft, splitAddresses, who,
  type Draft, type Picked,
} from "./mail";
import { MailBody } from "./MailBody";
import { pickMailFiles, readBase64 } from "./mailFiles";

/** The mailbox as this person may use it, or nothing when they may not
 * (a 403 or 404 is an answer, not an error: no row, no retries). */
export function useMailbox(enabled = true) {
  return useQuery({ queryKey: ["webmail", "summary"], queryFn: mailApi.summary, enabled, retry: false, staleTime: 60_000 });
}

const refreshMail = (qc: ReturnType<typeof useQueryClient>) => qc.invalidateQueries({ queryKey: ["webmail"] });

/** More's Mail row: in the office's and staff's views, when the API lets
 * this person in. */
export function MailRow() {
  const r = useSchoolRoles();
  const box = useMailbox(r.ready && (r.office || r.bursar || r.teaches || r.gate || r.houseMaster));
  if (!box.data) return null;
  const unread = box.data.unread?.inbox ?? 0;
  return (
    <Row icon="mail" title="Mail" sub={box.data.address} testID="more-mail"
      right={unread ? <Badge label={String(unread)} tone="brand" /> : null}
      onPress={() => router.push("/school/mail" as never)} />
  );
}

function confirm(title: string, message: string, go: () => void) {
  if (Platform.OS === "web") { go(); return; }
  Alert.alert(title, message, [{ text: "Cancel", style: "cancel" }, { text: title, style: "destructive", onPress: go }]);
}

// ── A folder ──────────────────────────────────────────────────────────────

export function MailBox() {
  const colors = useColors();
  const st = useSt();
  const b = useBrand();
  const qc = useQueryClient();
  const toast = useToast();
  const box = useMailbox();
  const [folder, setFolder] = useState<Folder>("inbox");
  const [typed, setTyped] = useState("");
  const q = useDebounced(typed);
  // A search looks in every folder but Trash, as the website's does.
  const shown: ListFolder = q ? "all" : folder;
  const pages = useInfiniteQuery({
    queryKey: ["webmail", "list", shown, q],
    queryFn: ({ pageParam }) => mailApi.list(shown, q, pageParam),
    initialPageParam: "",
    getNextPageParam: (last) => last.next || undefined,
  });
  const items = useMemo(() => (pages.data?.pages ?? []).flatMap((p) => p.messages ?? []), [pages.data]);
  const wheel = usePullRefresh(pages.isRefetching, () => { pages.refetch(); box.refetch(); });
  const empty = useMutation({
    mutationFn: (f: "trash" | "junk") => mailApi.empty(f),
    onSuccess: () => refreshMail(qc),
    onError: (e) => toast(errText(e), { error: true }),
  });
  const s = box.data;
  const binned = !q && (folder === "trash" || folder === "junk");
  return (
    <Screen title="Mail" scroll={false}
      right={s?.can_send ? <Pressable onPress={() => router.push("/school/mail/compose" as never)} hitSlop={8} accessibilityRole="button"
        accessibilityLabel="Write" testID="mail-write" style={{ paddingHorizontal: 10 }}><Icon name="edit" size={22} color={b.primary} /></Pressable> : null}>
      {box.error ? <ErrorBox message={errText(box.error)} onRetry={() => box.refetch()} /> : null}
      <FlatList data={items} keyExtractor={(m) => String(m.id)} contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />}
        onEndReached={() => { if (pages.hasNextPage && !pages.isFetchingNextPage) pages.fetchNextPage(); }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 10, paddingTop: 4, paddingBottom: 8 }}>
            {s ? <Text style={st.quota} testID="mail-quota">{`${s.address} · ${quotaLine(s.used_bytes, s.quota_bytes)}`}</Text> : null}
            {s?.full ? <Note tone="warn" text="Mailbox full" testID="mail-full" style={{ marginHorizontal: gutter }} /> : null}
            <View style={st.search}>
              <Icon name="search" size={18} color={colors.subtle} />
              <TextInput value={typed} onChangeText={setTyped} placeholder="Search mail" placeholderTextColor={colors.subtle}
                style={st.searchInput} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search mail" testID="mail-search" />
            </View>
            {!q ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}>
                {folders.map(([f, label]) => (
                  <Chip key={f} label={label} on={f === folder} onPress={() => setFolder(f)} testID={`mail-folder-${f}`}
                    count={f === "inbox" || f === "junk" ? (s?.unread?.[f] || undefined) : undefined} />
                ))}
              </ScrollView>
            ) : null}
            {binned && items.length ? (
              <Button small kind="danger" icon="trash" label={`Empty ${folderName(folder)}`} busy={empty.isPending} style={{ marginHorizontal: gutter, alignSelf: "flex-start" }}
                testID="mail-empty" onPress={() => confirm(`Empty ${folderName(folder)}`, "Delete these messages for good?", () => empty.mutate(folder as "trash" | "junk"))} />
            ) : null}
          </View>
        }
        ListEmptyComponent={pages.isPending ? <Loading /> : pages.error ? <ErrorBox message={errText(pages.error)} onRetry={() => pages.refetch()} />
          : <Empty icon="mail" title={q ? "Nothing found" : "No mail"} />}
        ListFooterComponent={pages.isFetchingNextPage ? <Loading /> : null}
        renderItem={({ item }) => <MailLine m={item} sentView={folder === "sent" && !q} />} />
    </Screen>
  );
}

function MailLine({ m, sentView }: { m: MailItem; sentView: boolean }) {
  const colors = useColors();
  const st = useSt();
  const b = useBrand();
  // In Sent, who it went to; everywhere else, who it is from.
  const name = sentView ? `To ${(m.to ?? []).map(who).join(", ")}` : who(m.from);
  return (
    <Pressable onPress={() => router.push({ pathname: "/school/mail/[id]", params: { id: String(m.id) } } as never)} accessibilityRole="button"
      testID={`mail-${m.id}`} style={({ pressed }) => [st.line, !m.seen && { backgroundColor: b.soft }, pressed && { opacity: 0.85 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={st.lineTop}>
          <Text style={[st.who, !m.seen && { fontWeight: "800" }]} numberOfLines={1}>{name || "(nobody)"}</Text>
          <Text style={st.when}>{whenShort(m.at)}</Text>
        </View>
        <Text style={[st.subject, !m.seen && { fontWeight: "700" }]} numberOfLines={1}>{m.subject || "(no subject)"}</Text>
        {m.snippet ? <Text style={st.snippet} numberOfLines={2}>{m.snippet}</Text> : null}
      </View>
      <View style={{ alignItems: "center", gap: 6, paddingTop: 2 }}>
        {!m.seen ? <View style={[st.dot, { backgroundColor: b.primary }]} accessibilityLabel="Unread" /> : null}
        {m.attachments ? <Icon name="clipboard" size={16} color={colors.subtle} /> : null}
      </View>
    </Pressable>
  );
}

// ── One message ──────────────────────────────────────────────────────────

export function MailRead({ id }: { id: number }) {
  const colors = useColors();
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const barBottom = useBottomRoom(6);
  const qc = useQueryClient();
  const toast = useToast();
  const box = useMailbox();
  const [images, setImages] = useState(false);
  const msg = useQuery({ queryKey: ["webmail", "message", id, images], queryFn: () => mailApi.read(id, images) });
  // Opening it marked it read: the counts and the list change.
  useEffect(() => {
    if (msg.data) {
      qc.invalidateQueries({ queryKey: ["webmail", "summary"] });
      qc.invalidateQueries({ queryKey: ["webmail", "list"] });
    }
  }, [msg.data, qc]);
  const move = useMutation({
    mutationFn: (folder: Folder) => mailApi.mark(id, { folder }),
    onSuccess: (_, folder) => { refreshMail(qc); toast(`Moved to ${folderName(folder)}`); router.back(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const gone = useMutation({
    mutationFn: () => mailApi.deleteForGood(id),
    onSuccess: () => { refreshMail(qc); toast("Deleted"); router.back(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const unread = useMutation({
    mutationFn: () => mailApi.mark(id, { seen: false }),
    onSuccess: () => { refreshMail(qc); router.back(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const m = msg.data;
  if (!m) {
    return (
      <Screen title="Mail">
        {msg.isPending ? <Loading /> : <ErrorBox message={errText(msg.error)} onRetry={() => msg.refetch()} />}
      </Screen>
    );
  }
  const self = box.data?.address ?? "";
  const sentBySchool = m.folder === "sent" || m.from.address.toLowerCase() === self.toLowerCase();
  const moves = movesFor(m.folder, sentBySchool);
  const canSend = !!box.data?.can_send;
  const write = (kind: "reply" | "all" | "forward") =>
    router.push({ pathname: "/school/mail/compose", params: kind === "forward" ? { forward: String(id) } : { reply: String(id), all: kind === "all" ? "1" : "" } } as never);
  const people = [
    (m.to ?? []).length ? `To ${(m.to ?? []).map(who).join(", ")}` : "",
    (m.cc ?? []).length ? `Cc ${(m.cc ?? []).map(who).join(", ")}` : "",
  ].filter(Boolean).join(" · ");
  const actions: { key: string; icon: IconName; label: string; go: () => void; show: boolean }[] = [
    { key: "reply", icon: "left", label: "Reply", go: () => write("reply"), show: canSend },
    { key: "all", icon: "users", label: "Reply all", go: () => write("all"), show: canSend },
    { key: "forward", icon: "send", label: "Forward", go: () => write("forward"), show: canSend },
    { key: "archive", icon: "folder", label: "Archive", go: () => move.mutate("archive"), show: moves.archive },
    { key: "junk", icon: "shield", label: moves.junk === "not-junk" ? "Not junk" : "Junk",
      go: () => move.mutate(moves.junk === "not-junk" ? "inbox" : "junk"), show: !!moves.junk },
    { key: "restore", icon: "reset", label: `Move to ${folderName(moves.restore ?? "inbox")}`, go: () => move.mutate(moves.restore ?? "inbox"), show: !!moves.restore },
    { key: "unread", icon: "mail", label: "Unread", go: () => unread.mutate(), show: !sentBySchool },
    { key: "delete", icon: "trash", label: moves.deleteForGood ? "Delete for good" : "Delete",
      go: () => moves.deleteForGood ? confirm("Delete for good", "This message will be gone for good.", () => gone.mutate()) : move.mutate("trash"), show: true },
  ];
  const head = (
    <View style={{ gap: 8, paddingHorizontal: gutter, paddingTop: 4 }}>
      <Text style={st.readSubject} selectable testID="mail-subject">{m.subject || "(no subject)"}</Text>
      <Text style={st.readFrom} selectable>{addressOf(m.from)}</Text>
      {people ? <Text style={st.readPeople} selectable numberOfLines={3}>{people}</Text> : null}
      <Text style={st.when}>{whenShort(m.at)}</Text>
      {m.junk_reason ? <Note tone="warn" text="Junk" /> : null}
      {m.remote_images > 0 && !images ? (
        <Button small icon="eye" label="Show images" onPress={() => setImages(true)} style={{ alignSelf: "flex-start" }} testID="mail-images" />
      ) : null}
      {(m.files ?? []).length ? (
        <Group>
          {(m.files ?? []).map((f, i, all) => (
            <Row key={f.index} icon="doc" title={f.name} sub={bytes(f.size)} last={i === all.length - 1} testID={`mail-file-${f.index}`}
              onPress={() => downloadAndShare(f.url, f.name, f.content_type).catch((e) => toast(errText(e), { error: true }))} />
          ))}
        </Group>
      ) : null}
      {(m.deliveries ?? []).length ? (
        <Group>
          {(m.deliveries ?? []).map((d, i, all) => (
            <Row key={d.address} title={d.address} sub={d.error || null} last={i === all.length - 1}
              right={<Badge label={d.status === "sent" ? "Sent" : d.status === "failed" ? "Not delivered" : "Sending"}
                tone={d.status === "sent" ? "ok" : d.status === "failed" ? "danger" : "neutral"} />} />
          ))}
        </Group>
      ) : null}
    </View>
  );
  const bar = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.bar} contentContainerStyle={[st.barIn, { paddingBottom: barBottom }]}>
      {actions.filter((a) => a.show).map((a) => (
        <Pressable key={a.key} onPress={a.go} accessibilityRole="button" accessibilityLabel={a.label} testID={`mail-${a.key}`} style={st.barBtn}>
          <Icon name={a.icon} size={20} color={colors.text} />
          <Text style={st.barText}>{a.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
  // HTML in its own scrolling view under the header; plain text (or a
  // message that could not be read as MIME) as selectable words.
  return m.html ? (
    <Screen title={folderName(m.folder)} scroll={false} footer={bar}>
      {head}
      <View style={{ flex: 1, marginTop: 10 }}><MailBody html={m.html} images={images} /></View>
    </Screen>
  ) : (
    <Screen title={folderName(m.folder)} footer={bar}>
      {head}
      {/* A text view on the iPhone, so part of the message can be chosen. */}
      <ReadingText style={[st.text, m.broken && st.mono]} selectable testID="mail-text">{m.text}</ReadingText>
    </Screen>
  );
}

// ── Writing ──────────────────────────────────────────────────────────────

/** A new message (no params), a reply (reply=id, all=1 for everyone) or a
 * forward (forward=id). */
export function MailCompose({ reply, all, forward }: { reply?: number; all?: boolean; forward?: number }) {
  const colors = useColors();
  const st = useSt();
  const b = useBrand();
  const qc = useQueryClient();
  const toast = useToast();
  const box = useMailbox();
  const from = reply || forward;
  const orig = useQuery({ queryKey: ["webmail", "message", from, false], queryFn: () => mailApi.read(from!, false), enabled: !!from });
  // What the person has typed; until then the draft is made from the
  // original once it is here (worked out while drawing, not set from an
  // effect), so a refetch never overwrites what was typed.
  const [typed, setDraft] = useState<Draft | null>(null);
  const draft: Draft | null = typed
    ?? (!from ? { to: "", cc: "", bcc: "", subject: "", text: "" }
      : orig.data && box.data ? (forward ? forwardDraft(orig.data) : replyDraft(orig.data, box.data.address, !!all)) : null);
  const [files, setFiles] = useState<Picked[]>([]);
  // A forward's own files go with it and count against the limits.
  const carried: Picked[] = forward && orig.data ? (orig.data.files ?? []).map((f) => ({ uri: f.url, name: f.name, type: f.content_type, size: f.size })) : [];
  const send = useMutation({
    mutationFn: async (d: Draft) => mailApi.send({
      to: splitAddresses(d.to), cc: splitAddresses(d.cc), bcc: splitAddresses(d.bcc), subject: d.subject.trim(), text: d.text,
      reply_to: d.replyTo, forward_of: d.forwardOf,
      attachments: await Promise.all(files.map(async (f) => ({ name: f.name, content_type: f.type, data: await readBase64(f.uri) }))),
    }),
    onSuccess: () => { refreshMail(qc); toast("Sent"); router.back(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  if (!draft) {
    return <Screen title="Write">{orig.error ? <ErrorBox message={errText(orig.error)} onRetry={() => orig.refetch()} /> : <Loading />}</Screen>;
  }
  const set = (k: keyof Draft) => (v: string) => setDraft({ ...draft, [k]: v });
  const go = () => {
    const problem = draftProblem(draft, [...carried, ...files]);
    if (problem) { toast(problem, { error: true }); return; }
    send.mutate(draft);
  };
  const attach = async () => {
    try {
      const picked = await pickMailFiles();
      if (picked.length) setFiles([...files, ...picked]);
    } catch (e) {
      toast(errText(e), { error: true });
    }
  };
  return (
    <Screen title={reply ? "Reply" : forward ? "Forward" : "Write"}
      right={<Pressable onPress={go} disabled={send.isPending} hitSlop={8} accessibilityRole="button" accessibilityLabel="Send" testID="mail-send"
        style={{ paddingHorizontal: 10, opacity: send.isPending ? 0.5 : 1 }}><Icon name="send" size={22} color={b.primary} /></Pressable>}>
      <Text style={st.fromLine}>{box.data ? `${box.data.name} <${box.data.address}>` : ""}</Text>
      <Group>
        <Field label="To" value={draft.to} onChange={set("to")} testID="mail-to" address />
        <Field label="Cc" value={draft.cc} onChange={set("cc")} testID="mail-cc" address />
        <Field label="Bcc" value={draft.bcc} onChange={set("bcc")} testID="mail-bcc" address />
        <Field label="Subject" value={draft.subject} onChange={set("subject")} testID="mail-subject-input" last />
      </Group>
      <TextInput value={draft.text} onChangeText={set("text")} multiline placeholder="Message" placeholderTextColor={colors.subtle}
        style={st.bodyInput} textAlignVertical="top" accessibilityLabel="Message" testID="mail-text-input" />
      <SectionTitle title="Files" right={<Button small icon="plus" label="Attach" onPress={attach} testID="mail-attach" />} />
      {carried.length || files.length ? (
        <Group>
          {carried.map((f, i) => <Row key={`c${i}`} icon="doc" title={f.name} sub={bytes(f.size)} last={!files.length && i === carried.length - 1} />)}
          {files.map((f, i) => (
            <Row key={f.uri} icon="doc" title={f.name} sub={bytes(f.size)} last={i === files.length - 1}
              right={<Pressable onPress={() => setFiles(files.filter((_, j) => j !== i))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`}>
                <Icon name="x" size={18} color={colors.subtle} /></Pressable>} />
          ))}
        </Group>
      ) : null}
    </Screen>
  );
}

function Field({ label, value, onChange, testID, address, last }: {
  label: string; value: string; onChange: (v: string) => void; testID: string; address?: boolean; last?: boolean;
}) {
  const st = useSt();
  return (
    <View style={[st.field, !last && st.fieldLine]}>
      <Text style={st.fieldLabel}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} style={st.fieldInput} accessibilityLabel={label} testID={testID}
        autoCapitalize={address ? "none" : "sentences"} autoCorrect={!address} keyboardType={address ? "email-address" : "default"} />
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  quota: { color: colors.subtle, fontSize: 13, paddingHorizontal: gutter },
  search: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: gutter, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, minHeight: 44, fontSize: 16, color: colors.text },
  line: { flexDirection: "row", gap: 10, paddingHorizontal: gutter, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  lineTop: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  who: { flex: 1, color: colors.text, fontSize: 15.5, fontWeight: "600" },
  when: { color: colors.subtle, fontSize: 12.5 },
  subject: { color: colors.text, fontSize: 14.5 },
  snippet: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  readSubject: { color: colors.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.2 },
  readFrom: { color: colors.text, fontSize: 14.5, fontWeight: "600" },
  readPeople: { color: colors.muted, fontSize: 13.5 },
  text: { color: colors.text, fontSize: 15.5, lineHeight: 22, paddingHorizontal: gutter, paddingTop: 14 },
  mono: { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), fontSize: 13 },
  bar: { flexGrow: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
  barIn: { paddingHorizontal: 8, paddingVertical: 6, gap: 4 },
  barBtn: { alignItems: "center", gap: 2, minWidth: 64, paddingHorizontal: 8, paddingVertical: 6 },
  barText: { color: colors.text, fontSize: 12 },
  fromLine: { color: colors.muted, fontSize: 13.5, paddingHorizontal: gutter, paddingVertical: 8 },
  field: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 },
  fieldLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  fieldLabel: { width: 58, color: colors.muted, fontSize: 14.5 },
  fieldInput: { flex: 1, minHeight: 46, fontSize: 16, color: colors.text },
  bodyInput: { minHeight: 220, margin: gutter, padding: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, fontSize: 16, lineHeight: 22, color: colors.text },
}));
