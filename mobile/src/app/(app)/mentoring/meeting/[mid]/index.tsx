// One mentoring meeting (docs/mentoring.md; web/src/mentoring/MeetingPage.tsx):
// when, its link, the agenda, the calendar file and Google Calendar, and the
// notes the mentor wrote after.
//
// People meet outside the app: Join opens the meeting's link (Google Meet,
// Zoom, WhatsApp...) in whatever app or browser the phone gives it. The
// mentor (or a manager) can edit the meeting, cancel it with a reason, or
// say it did not happen; writing the notes after is desk work and stays on
// the website.
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";

import { api } from "@/api/client";
import { ReportLink, ReportProblem } from "@/components/ReportProblem";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, ErrorBox, Loading, useText, useToast } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";
import { Field } from "@/features/scholarships/parts";
import { downloadAndShare } from "@/features/shared/download";
import { hasStarted, joinLink, lagosShort, statusLabel } from "@/features/mentoring/rules";

export default function MeetingScreen() {
  const mid = Number(useLocalSearchParams<{ mid: string }>().mid);
  const toast = useToast();
  const text = useText();
  const st = useSt();
  const q = useQuery({ queryKey: ["mentoring", "meeting", mid], queryFn: () => api.get("/api/v1/mentoring-meetings/{mid}", { params: { mid } }), enabled: mid > 0, refetchInterval: 60_000 });
  const ics = useMutation({
    mutationFn: () => downloadAndShare(`/api/v1/mentoring-meetings/${mid}/calendar.ics`, `meeting-${mid}.ics`, "text/calendar"),
    onError: (e) => toast((e as Error).message || "No calendar file.", { error: true }),
  });
  const qc = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  // The meeting, and the mentoring's list it sits in.
  const refresh = () => qc.invalidateQueries({ queryKey: ["mentoring"] });
  const cancel = useMutation({
    mutationFn: () => api.post("/api/v1/mentoring-meetings/{mid}/cancel", { reason: reason.trim() }, { params: { mid } }),
    onSuccess: async () => { setCancelling(false); await refresh(); toast("Meeting cancelled. Everybody in it is told."); },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  const missed = useMutation({
    mutationFn: () => api.post("/api/v1/mentoring-meetings/{mid}/missed", undefined, { params: { mid } }),
    onSuccess: refresh,
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  const one = q.data;
  const m = one?.meeting;
  // A meeting or its notes, reported by the mentor or the scholar.
  const [reporting, setReporting] = useState<"meeting" | "note" | null>(null);
  return (
    <Screen title={m?.topic ?? "Meeting"} refreshing={q.isRefetching} onRefresh={() => q.refetch()} testID="meeting">
      {q.isPending ? <Loading /> : q.error || !one || !m ? <ErrorBox message={q.error?.message ?? "This meeting could not be opened."} onRetry={() => q.refetch()} /> : (() => {
        const join = joinLink(m);
        const withWhom = one.side === "mentor" ? one.scholar : one.side === "scholar" ? `${one.mentor.name}, your mentor` : `${one.mentor.name} and ${one.scholar}`;
        return (
          <>
            <View style={st.head}>
              <Text style={text.muted}>{`With ${withWhom} · ${one.organisation.name}`}</Text>
              {m.status !== "scheduled" ? <Badge tone={m.status === "cancelled" ? "danger" : "warn"} label={statusLabel[m.status] ?? m.status} />
                : m.over ? <Badge label="Held" /> : <Badge tone="brand" label="Booked" />}
            </View>
            <Card style={st.card}>
              <Pair name="When" value={m.when} />
              {m.link ? <Pair name="Meeting link" value={m.link} selectable testID="meeting-link-text" />
                : m.status === "scheduled" && !m.over ? <Text style={text.muted}>No meeting link yet.</Text> : null}
              {m.manager ? <Pair name="Also joining" value={m.manager.name} /> : null}
              {m.status === "cancelled" && m.cancel_reason ? <Pair name="Why cancelled" value={m.cancel_reason} /> : null}
              {m.agenda ? <Pair name="Agenda" value={m.agenda} /> : null}
              {m.status === "scheduled" ? (
                <View style={{ gap: 8 }}>
                  {/* Only ever an https address: the API refuses anything else. */}
                  {join ? <Button kind="primary" icon="external" label="Join" onPress={() => Linking.openURL(join)} testID="meeting-join" /> : null}
                  <Button icon="download" label="Calendar file (.ics)" busy={ics.isPending} onPress={() => ics.mutate()} />
                  {m.google_calendar_url ? <Button icon="calendar" label="Add to Google Calendar" onPress={() => Linking.openURL(m.google_calendar_url)} /> : null}
                  {one.can_edit && !m.over ? <Button icon="edit" label="Edit" onPress={() => router.push(`/mentoring/meeting/${m.id}/edit` as never)} testID="meeting-edit" /> : null}
                  {one.can_edit && !m.over && !cancelling ? <Button label="Cancel the meeting" onPress={() => setCancelling(true)} testID="meeting-cancel" /> : null}
                  {one.can_edit && hasStarted(m) ? <Button label="It did not happen" busy={missed.isPending} onPress={() => missed.mutate()} /> : null}
                  {cancelling ? (
                    <View style={st.confirm}>
                      <Text style={st.h3}>Cancel this meeting?</Text>
                      <Text style={text.small}>Everybody in it is emailed, and the calendar file takes it off their calendars.</Text>
                      <Field label="Why" optional value={reason} onChangeText={setReason} maxLength={500} testID="meeting-cancel-reason" />
                      <Button kind="danger" label="Cancel the meeting" busy={cancel.isPending} onPress={() => cancel.mutate()} testID="meeting-cancel-confirm" />
                      <Button label="Keep it" onPress={() => setCancelling(false)} />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Card>
            <Card style={[st.card, { marginTop: 14 }]}>
              <Text style={st.h3}>Notes and next steps</Text>
              {!one.notes || (!one.notes.shared && !one.notes.next_steps) ? (
                <Text style={text.muted}>{one.side === "mentor" ? "Write the notes on the website once the meeting starts." : "The mentor writes the notes after the meeting."}</Text>
              ) : (
                <>
                  {one.notes.shared ? <Pair name="What you talked about" value={one.notes.shared} /> : null}
                  {one.notes.next_steps ? <Pair name="Next steps" value={one.notes.next_steps} /> : null}
                  {one.notes.private ? <Pair name="Your private note" value={one.notes.private} /> : null}
                  <Text style={text.small}>{`Written by ${one.notes.updated_by}, ${lagosShort(one.notes.updated_at)}.`}</Text>
                  {one.side !== "manager" ? <ReportLink label="Report a problem with these notes" onPress={() => setReporting("note")} testID="meeting-report-notes" /> : null}
                </>
              )}
            </Card>
            {one.side !== "manager" ? (
              <View style={{ paddingHorizontal: gutter, marginTop: 10 }}>
                <ReportLink label="Report a problem with this meeting" onPress={() => setReporting("meeting")} testID="meeting-report" />
              </View>
            ) : null}
            <ReportProblem open={reporting !== null} onClose={() => setReporting(null)} title="Report a problem"
              about={`${reporting === "note" ? "The notes of" : "The meeting"} “${m.topic}”, ${m.when}. The meeting${reporting === "note" ? ", its notes" : ""} and your last messages go with your report.`}
              who={one.side === "scholar" ? "The programme’s managers will see this. Your mentor is not told." : "The programme’s managers will see this. The scholar is not told."}
              send={(body) => api.post("/api/v1/mentoring/{id}/reports", { about: reporting ?? "meeting", meeting_id: m.id, ...body }, { params: { id: m.assignment_id } })} />
          </>
        );
      })()}
    </Screen>
  );
}

/** A label and its value; `selectable` lets the value be copied (a link). */
function Pair({ name, value, selectable, testID }: { name: string; value: string; selectable?: boolean; testID?: string }) {
  const text = useText();
  return <View style={{ gap: 2 }}><Text style={text.label}>{name}</Text><Text style={text.body} selectable={selectable} testID={testID}>{value}</Text></View>;
}

const useSt = makeStyles((colors) => ({
  head: { paddingHorizontal: gutter, gap: 8, marginBottom: 12 },
  card: { marginHorizontal: gutter, gap: 12 },
  h3: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  confirm: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 12 },
}));
