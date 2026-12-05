// Messages between a family and the school about one student (GET/POST
// /school/messages; docs/push.md says each side is told on their phone). A
// parent writes to the form teacher; the form teacher and the office answer.
// One thread per student, as a chat.
import { useRef, useState } from "react";
import { router } from "expo-router";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { Answer } from "@/api/typed";
import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { MathText } from "@/components/MathText";
import { ReportLink, ReportProblem } from "@/components/ReportProblem";
import { Screen } from "@/components/Screen";
import { Badge, Empty, ErrorBox, Group, Loading, Row, SectionTitle, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useBottomRoom } from "@/lib/bottomRoom";
import { useConfirmLeave } from "@/lib/confirmLeave";
import { whenShort } from "./calendar";
import { errText } from "./hooks";

type Threads = Answer<"/api/v1/school/messages", "get">;
/** One message of a thread with a student's school. */
export type ThreadMessage = NonNullable<Answer<"/api/v1/school/messages/students/{id}", "get">["messages"]>[number];

/** The list as the view sees it (lib/roles.ts): in Parent, the person's
 * children's threads and writing to the form teacher; in the office's or
 * staff's view, every thread the API gives them and no "Write to the form
 * teacher", which is a parent's. Pure. */
export function threadsInView(data: Threads | undefined, parentView: boolean) {
  const children = data?.can_write_about ?? [];
  const mine = new Set(children.map((c) => c.student_id));
  const threads = (data?.threads ?? []).filter((t) => !parentView || mine.has(t.student_id));
  const started = new Set(threads.map((t) => t.student_id));
  return { threads, fresh: parentView ? children.filter((c) => !started.has(c.student_id)) : [] };
}

export function MessageList() {
  const st = useSt();
  const roles = useSchoolRoles();
  const q = useQuery({ queryKey: ["school", "messages"], queryFn: () => api.get("/api/v1/school/messages") });
  // roles is the view's: parent is true only in the Parent view.
  const { threads, fresh } = threadsInView(q.data, roles.parent);
  const open = (id: number, name: string) => router.push({ pathname: "/school/messages/[student]", params: { student: String(id), name } });
  return (
    <Screen title="Messages" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && !threads.length && !fresh.length ? <Empty icon="chat" title="No messages" /> : null}
      {threads.length ? (
        <Group>
          {threads.map((t, i) => (
            <Row key={t.student_id} icon="chat" title={t.student} sub={t.last_body} last={i === threads.length - 1} testID={`thread-${t.student_id}`}
              onPress={() => open(t.student_id, t.student)}
              right={<View style={{ alignItems: "flex-end", gap: 4 }}>
                <Text style={st.when}>{whenShort(t.last_at)}</Text>
                {t.unread ? <Badge label={String(t.unread)} tone="brand" /> : t.awaiting_reply ? <Badge label="Awaiting reply" tone="warn" /> : null}
              </View>} />
          ))}
        </Group>
      ) : null}
      {fresh.length ? (
        <>
          <SectionTitle title="Write to the form teacher" />
          <Group>
            {fresh.map((c, i) => (
              <Row key={c.student_id} icon="edit" title={c.student} sub={`${c.class} · ${c.form_teacher || "no form teacher yet"}`} last={i === fresh.length - 1}
                onPress={() => open(c.student_id, c.student)} />
            ))}
          </Group>
        </>
      ) : null}
    </Screen>
  );
}

export function MessageThread({ studentId, name }: { studentId: number; name: string }) {
  const colors = useColors();
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const composeBottom = useBottomRoom(10);
  const b = useBrand();
  const toast = useToast();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  // Back with a message half written asks first (lib/confirmLeave).
  useConfirmLeave(!!text.trim());
  const list = useRef<FlatList>(null);
  const q = useQuery({ queryKey: ["school", "thread", studentId], queryFn: () => api.get("/api/v1/school/messages/students/{id}", { params: { id: studentId } }), refetchInterval: 30_000 });
  const send = useMutation({
    mutationFn: () => api.post("/api/v1/school/messages", { student_id: studentId, body: text.trim() }),
    onSuccess: () => { setText(""); qc.invalidateQueries({ queryKey: ["school", "thread", studentId] }); qc.invalidateQueries({ queryKey: ["school", "messages"] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const msgs = q.data?.messages ?? [];
  // A parent may report a problem with the thread to the school's office;
  // the school's side has the office to go to already.
  const [reporting, setReporting] = useState(false);
  const home = q.data ? !q.data.from_school : false;
  return (
    <Screen title={q.data?.student ?? name} scroll={false}>
      <KeyboardRoom>
        {q.data ? <Text style={st.sub}>{`${q.data.class}${q.data.form_teacher ? ` · Form teacher: ${q.data.form_teacher}` : ""}`}</Text> : null}
        {home ? (
          <View style={{ paddingHorizontal: gutter }}>
            <ReportLink onPress={() => setReporting(true)} testID="thread-report" />
            <ReportProblem open={reporting} onClose={() => setReporting(false)} title="Report a problem"
              about={`Your messages with the school about ${q.data?.student ?? name}. The last messages go with your report.`}
              who="The school’s office will see this, with the messages. The form teacher is not told."
              send={(body) => api.post("/api/v1/school/messages/students/{id}/reports", body, { params: { id: studentId } })} />
          </View>
        ) : null}
        {q.isPending ? <Loading /> : null}
        {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
        <FlatList ref={list} data={msgs} keyExtractor={(m) => String(m.id)} contentContainerStyle={{ padding: gutter, gap: 8, flexGrow: 1 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={q.data ? <Empty icon="chat" title="No messages yet" /> : null}
          renderItem={({ item: m }) => <MessageBubble m={m} />} />
        <View style={[st.compose, { paddingBottom: composeBottom }]}>
          <TextInput value={text} onChangeText={setText} placeholder="Write a message" placeholderTextColor={colors.subtle} multiline style={st.input} accessibilityLabel="Message" />
          <Pressable onPress={() => send.mutate()} disabled={!text.trim() || send.isPending} style={[st.send, { backgroundColor: b.primary }, (!text.trim() || send.isPending) && { opacity: 0.5 }]}
            accessibilityRole="button" accessibilityLabel="Send"><Icon name="send" size={20} color={b.onPrimary} /></Pressable>
        </View>
      </KeyboardRoom>
    </Screen>
  );
}

/** One message of a thread. Exported for the test builds' text screen
 * (app/e2e-richtext.tsx), whose walkthrough checks that a bubble, which
 * takes its words' width, shows them. */
export function MessageBubble({ m }: { m: ThreadMessage }) {
  const st = useSt();
  const b = useBrand();
  return (
    <View style={[st.bubble, m.mine ? [st.mine, { backgroundColor: b.primary }] : st.theirs]}>
      {!m.mine ? <Text style={st.sender}>{m.sender}</Text> : null}
      {/* Markdown, as on the website; on their own bubble links take its text colour. */}
      <MathText text={m.body} style={m.mine ? [st.body, { color: b.onPrimary }] : st.body} linkColour={m.mine ? b.onPrimary : undefined} gap={6} selectable fit />
      <Text style={[st.time, m.mine && { color: b.onPrimary, opacity: 0.8 }]}>{whenShort(m.sent_at)}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  when: { color: colors.subtle, fontSize: 12.5 },
  sub: { color: colors.muted, fontSize: 13.5, paddingHorizontal: gutter },
  bubble: { maxWidth: "82%", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  mine: { alignSelf: "flex-end", borderBottomRightRadius: 4 },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.card, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.line },
  sender: { color: colors.muted, fontSize: 12.5, fontWeight: "700", marginBottom: 2 },
  body: { color: colors.text, fontSize: 15.5, lineHeight: 21 },
  time: { color: colors.subtle, fontSize: 11.5, marginTop: 3, alignSelf: "flex-end" },
  compose: { flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: colors.well, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: colors.text },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
}));
