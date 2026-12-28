// One mentoring, from whichever side the person is on (docs/mentoring.md;
// web/src/mentoring/MentorshipPage.tsx): the conversation, the meetings
// and the career pathway, as three tabs. On the phone: writing in the
// conversation, the meetings coming up and before (the mentor books the
// next one here), and the pathway read with the scholar's steps ticked.
// Writing the pathway is the mentor's desk work and stays on the website,
// as the app's rule is for bigger things. Those who run the organisation's
// mentoring (can.end) may end it here, with its reason, in one step; the
// scholar (can.leave) ends their own, with none asked.
import { useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { ReportLink, ReportProblem } from "@/components/ReportProblem";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { Badge, Button, Card, Empty, ErrorBox, Loading, Note, Segmented, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { Field, Tick } from "@/features/scholarships/parts";
import { answerBadge, byDay, lagosShort, splitMeetings, statusLabel, type Meeting, type Mentorship } from "@/features/mentoring/rules";
import { useBottomRoom } from "@/lib/bottomRoom";

type Tab = "conversation" | "meetings" | "pathway";

export default function MentorshipScreen() {
  // `tab` opens on Meetings or Pathway (a link to a mentoring's meetings);
  // anything else is the conversation.
  const text = useText();
  const st = useSt();
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const id = Number(params.id);
  const [tab, setTab] = useState<Tab>(params.tab === "meetings" || params.tab === "pathway" ? params.tab : "conversation");
  const q = useQuery({ queryKey: ["mentoring", "one", id], queryFn: () => api.get("/api/v1/mentoring/{id}", { params: { id } }), enabled: id > 0 });
  const m = q.data;
  const other = m ? (m.side === "scholar" ? m.mentor.name : m.scholar) : "Mentoring";
  const title = m?.side === "manager" ? `${m.scholar} with ${m.mentor.name}` : other;
  const upcoming = m ? splitMeetings(m.meetings ?? []).upcoming.length : 0;
  const invited = !!m && m.active && m.scholar_answer === "invited";
  const answer = m ? answerBadge(m.scholar_answer, m.side) : null;
  return (
    <Screen title={title} scroll={false} testID="mentorship">
      {q.isPending ? <Loading /> : q.error || !m ? <ErrorBox message={q.error?.message ?? "This mentoring could not be opened."} onRetry={() => q.refetch()} /> : (
        <>
          <View style={st.top}>
            <Text style={text.small} numberOfLines={2}>{m.side === "scholar" ? `Your mentor for ${m.organisation.name} · ${m.programme}`
              : m.side === "mentor" ? `Your scholar · ${m.organisation.name} · ${m.programme}` : `${m.organisation.name} · ${m.programme}`}</Text>
            {!m.active ? <Badge label={`Ended${m.end_reason ? `: ${m.end_reason}` : ""}`} />
              : answer ? <Badge tone={answer.tone} label={answer.label} /> : null}
            {m.can.end ? <EndMentoring m={m} /> : m.can.leave ? <LeaveMentoring m={m} /> : null}
            {invited ? null : <Segmented<Tab> value={tab} onChange={setTab} options={[["conversation", "Conversation"], ["meetings", upcoming ? `Meetings · ${upcoming}` : "Meetings"], ["pathway", "Pathway"]]} />}
          </View>
          {/* An invitation still to answer: nothing happens in it until the
              scholar accepts (docs/mentoring.md, "The scholar accepts"). */}
          {invited ? (m.side === "scholar" ? <Invitation m={m} /> : <Note style={{ margin: gutter }} text={`Waiting for ${m.scholar} to accept.`} testID="mentoring-waiting" />)
            : tab === "conversation" ? <Conversation m={m} /> : tab === "meetings" ? <Meetings m={m} /> : <Pathway m={m} />}
        </>
      )}
    </Screen>
  );
}

// "End mentoring" (the website's EndMentoring in MentorshipPage.tsx): one
// sheet with the reason the API asks for, which the scholar and the mentor
// are told; the mentoring is kept to read, and its meetings still to come
// are cancelled.
function EndMentoring({ m }: { m: Mentorship }) {
  const text = useText();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const end = useMutation({
    mutationFn: () => api.post("/api/v1/orgs/{org}/mentoring/assignments/{aid}/end", { reason: reason.trim() }, { params: { org: m.organisation.slug, aid: m.id } }),
    onSuccess: () => {
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ["mentoring", "one", m.id] });
      void qc.invalidateQueries({ queryKey: ["mentoring", "mine"] });
      toast("Mentoring ended");
    },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <>
      <Button small icon="x" label="End mentoring" onPress={() => { setReason(""); setOpen(true); }} testID="mentoring-end" />
      <Sheet open={open} title="End mentoring" onClose={() => setOpen(false)} testID="mentoring-end-sheet"
        footer={<Button kind="danger" icon="x" label="End mentoring" disabled={!reason.trim()} busy={end.isPending} onPress={() => end.mutate()} testID="mentoring-end-sure" />}>
        <View style={{ padding: gutter, gap: 12 }}>
          <Text style={text.body}>{`${m.scholar} with ${m.mentor.name}`}</Text>
          <Field label="Reason" value={reason} onChangeText={setReason} maxLength={500} testID="mentoring-end-reason" />
        </View>
      </Sheet>
    </>
  );
}

// The scholar's own End mentoring (the website's LeaveMentoring): one sheet
// to be sure, no reason asked.
function LeaveMentoring({ m }: { m: Mentorship }) {
  const text = useText();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const leave = useMutation({
    mutationFn: () => api.post("/api/v1/mentoring/{id}/leave", undefined, { params: { id: m.id } }),
    onSuccess: (v) => {
      setOpen(false);
      qc.setQueryData(["mentoring", "one", m.id], v);
      void qc.invalidateQueries({ queryKey: ["mentoring", "mine"] });
      toast("Mentoring ended");
    },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <>
      <Button small icon="x" label="End mentoring" onPress={() => setOpen(true)} testID="mentoring-leave" />
      <Sheet open={open} title="End mentoring" onClose={() => setOpen(false)} testID="mentoring-leave-sheet"
        footer={<Button kind="danger" icon="x" label="End mentoring" busy={leave.isPending} onPress={() => leave.mutate()} testID="mentoring-leave-sure" />}>
        <View style={{ padding: gutter }}>
          <Text style={text.body}>{`${m.mentor.name} can no longer write to you or book meetings. ${m.mentor.name} and ${m.organisation.name} are told. Your conversation stays here to read.`}</Text>
        </View>
      </Sheet>
    </>
  );
}

// The scholar's answer to an organisation's invitation (security review
// 2026-11-16, item 5; the website's Invitation in MentorshipPage.tsx).
// Declining asks once more: the organisation is told, and must invite
// again to undo it.
function Invitation({ m }: { m: Mentorship }) {
  const text = useText();
  const st = useSt();
  const toast = useToast();
  const qc = useQueryClient();
  const [declining, setDeclining] = useState(false);
  const answer = useMutation({
    mutationFn: (yes: boolean) => api.post(yes ? "/api/v1/mentoring/{id}/accept" : "/api/v1/mentoring/{id}/decline", undefined, { params: { id: m.id } }),
    onSuccess: (v) => {
      qc.setQueryData(["mentoring", "one", m.id], v);
      qc.invalidateQueries({ queryKey: ["mentoring", "mine"] });
      toast(v.scholar_answer === "accepted" ? "Mentoring accepted" : "Mentoring declined");
    },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <ScrollView contentContainerStyle={{ padding: gutter, gap: 12 }}>
      <Card style={{ gap: 12 }} testID="mentoring-invitation">
        <Text style={st.h3}>{`${m.organisation.name} invites you to mentoring`}</Text>
        <Text style={text.body}>{`${m.mentor.name} would mentor you for ${m.programme}. Nothing starts until you accept.`}</Text>
        {declining ? (
          <>
            <Text style={text.muted}>{`Decline this mentoring? ${m.organisation.name} is told.`}</Text>
            <Button kind="danger" icon="x" label="Decline" busy={answer.isPending} onPress={() => answer.mutate(false)} testID="mentoring-decline-sure" />
            <Button label="Back" disabled={answer.isPending} onPress={() => setDeclining(false)} />
          </>
        ) : (
          <>
            <Button kind="primary" icon="check" label="Accept" busy={answer.isPending} onPress={() => answer.mutate(true)} testID="mentoring-accept" />
            <Button label="Decline" disabled={answer.isPending} onPress={() => setDeclining(true)} testID="mentoring-decline" />
          </>
        )}
      </Card>
    </ScrollView>
  );
}

function Conversation({ m }: { m: Mentorship }) {
  // Over the gesture bar, not under it (lib/bottomRoom).
  const composeBottom = useBottomRoom(10);
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const b = useBrand();
  const toast = useToast();
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const list = useRef<FlatList>(null);
  const q = useQuery({ queryKey: ["mentoring", "messages", m.id], queryFn: () => api.get("/api/v1/mentoring/{id}/messages", { params: { id: m.id } }), refetchInterval: 30_000 });
  const send = useMutation({
    mutationFn: () => api.post("/api/v1/mentoring/{id}/messages", { body: draft.trim() }, { params: { id: m.id } }),
    onSuccess: () => { setDraft(""); qc.invalidateQueries({ queryKey: ["mentoring", "messages", m.id] }); qc.invalidateQueries({ queryKey: ["mentoring", "mine"] }); },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  const msgs = q.data?.messages ?? [];
  const to = m.side === "scholar" ? m.mentor.name : m.scholar;
  // The two in the conversation may report a problem with it; managers
  // are the ones who review reports.
  const [reporting, setReporting] = useState(false);
  return (
    <KeyboardRoom>
      <ReportProblem open={reporting} onClose={() => setReporting(false)} title="Report a problem"
        about={`Your conversation with ${to}. The last messages go with your report.`}
        who={m.side === "scholar" ? "The programme’s managers will see this, with the conversation. Your mentor is not told." : "The programme’s managers will see this, with the conversation. The scholar is not told."}
        send={(body) => api.post("/api/v1/mentoring/{id}/reports", { about: "conversation", ...body }, { params: { id: m.id } })} />
      <FlatList ref={list} data={msgs} keyExtractor={(x) => String(x.id)} contentContainerStyle={{ padding: gutter, gap: 8, flexGrow: 1 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListHeaderComponent={<Text style={[text.small, { marginBottom: 6 }]}>{m.side === "manager"
          ? "You are reading to keep the scholar safe; only the two of them write here."
          : `Between you and ${to}. The organisation’s managers can read it, to keep everyone safe.`}</Text>}
        ListFooterComponent={m.side !== "manager" ? <ReportLink onPress={() => setReporting(true)} testID="mentoring-report" /> : null}
        ListEmptyComponent={q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : (
          <Empty icon="chat" title="Nothing written yet" text={m.side === "mentor" ? "Say hello and ask what they would like to talk about." : m.side === "scholar" ? "Say hello to your mentor." : "They have not written yet."} />
        )}
        renderItem={({ item: x }) => (
          <View style={[st.bubble, x.mine ? [st.mine, { backgroundColor: b.primary }] : st.theirs]}>
            {!x.mine ? <Text style={st.sender}>{x.sender}</Text> : null}
            <Text style={[st.body, x.mine && { color: b.onPrimary }]}>{x.body}</Text>
            <Text style={[st.time, x.mine && { color: b.onPrimary, opacity: 0.8 }]}>{`${lagosShort(x.sent_at)}${x.mine && x.read_at ? " · read" : ""}`}</Text>
          </View>
        )} />
      {m.can.message ? (
        <View style={[st.compose, { paddingBottom: composeBottom }]}>
          <TextInput value={draft} onChangeText={setDraft} placeholder={`Write to ${to}`} placeholderTextColor={colors.subtle} multiline maxLength={4000}
            style={st.input} accessibilityLabel={`Write to ${to}`} testID="mentoring-draft" />
          <Pressable onPress={() => send.mutate()} disabled={!draft.trim() || send.isPending}
            style={[st.send, { backgroundColor: b.primary }, (!draft.trim() || send.isPending) && { opacity: 0.5 }]}
            accessibilityRole="button" accessibilityLabel="Send"><Icon name="send" size={20} color={b.onPrimary} /></Pressable>
        </View>
      ) : !m.active ? <Note style={{ margin: gutter }} text="This mentoring has ended; it is kept to read." /> : null}
    </KeyboardRoom>
  );
}

function Meetings({ m }: { m: Mentorship }) {
  const text = useText();
  const st = useSt();
  const { upcoming, past } = splitMeetings(m.meetings ?? []);
  return (
    <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 40 }}>
      <Text style={text.small}>Times are Nigerian time.</Text>
      <Text style={st.h3}>Coming up</Text>
      {m.can.book ? <Button kind="primary" icon="calendar" label="Book a meeting" onPress={() => router.push(`/mentoring/${m.id}/book` as never)} testID="meeting-book" /> : null}
      {upcoming.length === 0 ? (
        <Card><Empty icon="calendar" title="No meeting booked" text={m.side === "scholar" ? "Your mentor books the meetings. Ask them in your conversation." : "Book the next one."} /></Card>
      ) : upcoming.map((x) => <MeetingRow key={x.id} x={x} />)}
      {past.length > 0 ? <><Text style={st.h3}>Before</Text>{past.map((x) => <MeetingRow key={x.id} x={x} />)}</> : null}
    </ScrollView>
  );
}

function MeetingRow({ x }: { x: Meeting }) {
  const colors = useColors();
  const text = useText();
  const st = useSt();
  return (
    <Card onPress={() => router.push(`/mentoring/meeting/${x.id}` as never)} testID={`meeting-${x.id}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={st.h3}>{x.topic}</Text>
          <Text style={text.small}>{`${lagosShort(x.starts_at)} · ${x.minutes} minutes`}</Text>
          {x.has_notes ? <Text style={text.small}>Notes written</Text> : null}
        </View>
        {x.status !== "scheduled" ? <Badge tone={x.status === "cancelled" ? "danger" : "warn"} label={statusLabel[x.status] ?? x.status} />
          : x.over ? <Badge label="Held" /> : <Badge tone="brand" label="Booked" />}
        <Icon name="right" size={18} color={colors.subtle} />
      </View>
    </Card>
  );
}

function Pathway({ m }: { m: Mentorship }) {
  const text = useText();
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const p = m.pathway;
  const tick = useMutation({
    mutationFn: (s: { id: number; done_at?: string }) => api.patch("/api/v1/mentoring/{id}/pathway/steps/{sid}", { done: !s.done_at }, { params: { id: m.id, sid: s.id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mentoring", "one", m.id] }),
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  const lists: [string, string[]][] = [["Interests", p.interests ?? []], ["Courses aimed at", p.courses ?? []], ["Careers aimed at", p.careers ?? []]];
  const empty = lists.every(([, l]) => l.length === 0) && !p.summary;
  const steps = p.steps ?? [];
  return (
    <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 40 }}>
      <Text style={text.small}>{`${m.scholar}’s interests, the courses and careers they aim at, and what to do next. ${m.side === "scholar" ? "Your mentor keeps it; you tick your steps." : "Kept across mentors; it is written on the website."}`}</Text>
      <Card style={{ gap: 12 }}>
        {empty ? <Text style={text.muted}>{m.side === "scholar" ? "Your mentor fills this in with you." : "Nothing yet. Talk about it in your first meeting."}</Text> : (
          <>
            {lists.map(([label, l]) => (
              <View key={label} style={{ gap: 6 }}>
                <Text style={text.label}>{label}</Text>
                {l.length === 0 ? <Text style={text.small}>None yet.</Text> : <View style={st.chips}>{l.map((x) => <Badge key={x} tone="brand" label={x} />)}</View>}
              </View>
            ))}
            {p.summary ? <View style={{ gap: 4 }}><Text style={text.label}>Summary</Text><Text style={text.body}>{p.summary}</Text></View> : null}
            {p.updated_at ? <Text style={text.small}>{`Last changed by ${p.updated_by}, ${lagosShort(p.updated_at)}.`}</Text> : null}
          </>
        )}
      </Card>
      <Text style={st.h3}>Next steps</Text>
      <Card>
        {steps.length === 0 ? <Text style={text.muted}>No steps yet.</Text> : steps.map((s) => (
          <Tick key={s.id} label={s.title} sub={byDay(s.due_on)} on={!!s.done_at} disabled={!m.can.tick_steps || tick.isPending} onChange={() => tick.mutate(s)} />
        ))}
      </Card>
    </ScrollView>
  );
}

const useSt = makeStyles((colors) => ({
  top: { paddingHorizontal: gutter, gap: 10, paddingBottom: 8 },
  h3: { color: colors.text, fontSize: 16, fontWeight: "700" },
  bubble: { maxWidth: "82%", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  mine: { alignSelf: "flex-end", borderBottomRightRadius: 4 },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.card, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.line },
  sender: { color: colors.muted, fontSize: 12.5, fontWeight: "700", marginBottom: 2 },
  body: { color: colors.text, fontSize: 15.5, lineHeight: 21 },
  time: { color: colors.subtle, fontSize: 11.5, marginTop: 3, alignSelf: "flex-end" },
  compose: { flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: colors.well, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: colors.text },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
}));
