// Leave from the hostel (exeats; docs/schools-and-results.md): a student's
// own, or each of a parent's children's (GET /school/exeats/mine), at every
// stage from asked to back, and asking for one (POST /school/exeats/mine)
// with the days and the reason. The house master approves and the gate sees
// it; those steps are theirs, on their screens.
//
// Staff ask for a student who may have no phone (POST /school/exeats): the
// office, the gate, a house master. They find the student by name or
// admission number (StudentSearch), never by scrolling the school. A
// person who is both (a house master with a child at the school) sees the
// part of the view they are in (lib/roles.ts), as everywhere in the app.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { Exeat } from "@/api/school";
import { DatePicker } from "@/components/DatePicker";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Chip, Empty, ErrorBox, Loading, Note, SectionTitle, useToast } from "@/components/ui";
import { useBoardingKnown } from "@/lib/boarding";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { shortDate, today } from "./calendar";
import { errText } from "./hooks";
import { StudentSearch, type FoundStudent } from "./StudentSearch";

export const EXEAT: Record<Exeat["status"], [string, "neutral" | "info" | "ok" | "warn" | "danger" | "brand"]> = {
  requested: ["Asked", "info"], approved: ["Approved", "brand"], signed: ["Signed", "brand"], refused: ["Refused", "danger"],
  out: ["Out", "warn"], returned: ["Back", "ok"], cancelled: ["Cancelled", "neutral"],
};

// The words for each step. Which steps a row offers is the API's to say
// (can): only what the one looking may do, so the gate is never shown
// Gone out before the leave's day, nor a house master Approve for another
// house.
export const STEP: Record<string, string> = { approve: "Approve", sign: "Sign", refuse: "Refuse", out: "Gone out", back: "Came back" };

/** A gate time as the lists show it: 21 Nov, 4:05 pm, by the school's clock. */
export function stamp(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
}

/** The leave's out and back times, "Out 21 Nov, 4:05 pm · Back …"; "" before it went. */
export function gateTimes(e: Pick<Exeat, "left_at" | "back_at">): string {
  return [e.left_at ? `Out ${stamp(e.left_at)}` : "", e.back_at ? `Back ${stamp(e.back_at)}` : ""].filter(Boolean).join(" · ");
}

/** One leave's badges: its stage, and Late when out past its day back. */
function LeaveBadges({ e }: { e: Exeat }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {e.late ? <Badge label="Late" tone="danger" /> : null}
      <Badge label={EXEAT[e.status][0]} tone={EXEAT[e.status][1]} />
    </View>
  );
}

// One view's part (lib/roles.ts): the office's and staff's asking for a
// student and who is out, or a student's or parent's own. A principal with
// a child switches to Parent for the child's.
export function Leave() {
  const roles = useSchoolRoles();
  // A day school has no leave (the API refuses it); reached anyway, say so.
  const { boarding, known } = useBoardingKnown();
  const staff = roles.office || roles.gate || roles.houseMaster;
  const own = roles.student || roles.parent;
  const qc = useQueryClient();
  return (
    <Screen title="Leave" refreshing={false} onRefresh={() => qc.invalidateQueries({ queryKey: ["school", "exeats"] })}>
      {!known ? <Loading /> : !boarding ? <Empty icon="calendar" title="Boarding is off" /> : staff ? <StaffLeave /> : own ? <OwnLeave /> : null}
    </Screen>
  );
}

function OwnLeave() {
  const colors = useColors();
  const st = useSt();
  const roles = useSchoolRoles();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["school", "exeats", "mine"], queryFn: () => api.get("/api/v1/school/exeats/mine") });
  const kids = useQuery({ queryKey: ["school", "messages"], queryFn: () => api.get("/api/v1/school/messages"), enabled: roles.parent });
  const children = kids.data?.can_write_about ?? [];
  const [asking, setAsking] = useState(false);
  const [child, setChild] = useState<number | null>(null);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  // Days come from the picker, so they are always well formed; Back on
  // cannot be before Leaving on (the picker's min says so too).
  const ok = !!from && !!to && to >= from && !!reason.trim() && (!roles.parent || child !== null);
  const ask = useMutation({
    mutationFn: () => api.post("/api/v1/school/exeats/mine", { leaving_on: from, returning_on: to, reason: reason.trim(), ...(roles.parent && child ? { student_id: child } : {}) }),
    onSuccess: () => { toast("Asked"); setAsking(false); setReason(""); qc.invalidateQueries({ queryKey: ["school", "exeats", "mine"] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const withdraw = useMutation({
    mutationFn: (id: number) => api.post("/api/v1/school/exeats/mine/{id}/withdraw", undefined, { params: { id } }),
    onSuccess: () => { toast("Withdrawn"); qc.invalidateQueries({ queryKey: ["school", "exeats", "mine"] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  return (
    <View>
      {asking ? (
        <Card style={{ marginHorizontal: gutter, marginBottom: 14, gap: 10 }}>
          <Text style={st.formTitle}>Ask for leave</Text>
          {roles.parent ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {children.map((c) => <Chip key={c.student_id} label={c.student} on={child === c.student_id} onPress={() => setChild(c.student_id)} />)}
            </View>
          ) : null}
          <DatePicker label="Leaving on" value={from} min={today()} onChange={(d) => { setFrom(d); if (to && to < d) setTo(""); }} testID="leave-from" />
          <DatePicker label="Back on" value={to} min={from || today()} placeholder="Choose the day back" onChange={setTo} testID="leave-to" />
          <TextInput value={reason} onChangeText={setReason} placeholder="Why (a wedding at home, the dentist…)" placeholderTextColor={colors.subtle} multiline style={[st.input, { height: 80, paddingTop: 10 }]} accessibilityLabel="Reason" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button label="Cancel" onPress={() => setAsking(false)} style={{ flex: 1 }} />
            <Button kind="primary" label="Ask" icon="send" busy={ask.isPending} disabled={!ok} onPress={() => ask.mutate()} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : <Button kind="primary" icon="plus" label="Ask for leave" onPress={() => setAsking(true)} style={{ marginHorizontal: gutter, marginBottom: 14 }} />}
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && !q.data.length ? <Empty icon="calendar" title="No leave" /> : null}
      {(q.data ?? []).map((e) => (
        <Card key={e.id} style={{ marginHorizontal: gutter, marginBottom: 10, gap: 4 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={st.who}>{e.student}</Text>
            <LeaveBadges e={e} />
          </View>
          <Text style={st.days}>{`${shortDate(e.leaving_on)} to ${shortDate(e.returning_on)}`}</Text>
          <Text style={st.meta}>{e.reason}</Text>
          {gateTimes(e) ? <Text style={st.meta}>{gateTimes(e)}</Text> : null}
          {e.note ? <Text style={st.meta}>{`Note: ${e.note}`}</Text> : null}
          {/* Their own request, while it is only asked for: a student's
              they asked themselves, a parent's they asked (the API's
              MayWithdrawAsked). The /mine list's can is always empty, so
              the button never showed while it read can. */}
          {e.status === "requested" && ((roles.student && e.asked_as === "student") || (roles.parent && e.asked_by_you))
            ? <Button small label="Withdraw" busy={withdraw.isPending} onPress={() => withdraw.mutate(e.id)} style={{ alignSelf: "flex-start", marginTop: 6 }} testID={`leave-withdraw-${e.id}`} /> : null}
        </Card>
      ))}
    </View>
  );
}

/** Staff asking for leave for a student: find them, then the days and the
 * reason. The student's house master may approve in the same step, and the
 * head of the house sign too (the API checks both again). */
function StaffLeave() {
  const colors = useColors();
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const [who, setWho] = useState<FoundStudent | null>(null);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [approve, setApprove] = useState(false);
  const [sign, setSign] = useState(false);
  const recent = useQuery({ queryKey: ["school", "exeats", "staff"], queryFn: () => api.get("/api/v1/school/exeats", { query: { limit: 50 } }) });
  // A step on one leave, as the API offers it (can): the house master
  // approves, the head signs, the gate records them gone and back.
  const step = useMutation({
    mutationFn: (v: { id: number; step: string }) => api.post(`/api/v1/school/exeats/{id}/${v.step}` as "/api/v1/school/exeats/{id}/approve", {}, { params: { id: v.id } }),
    onSuccess: (e) => { toast(`${e.student}: ${EXEAT[e.status][0]}`); qc.invalidateQueries({ queryKey: ["school", "exeats"] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  // Whether the one asking keeps this student's house, and heads it.
  const profile = useQuery({
    queryKey: ["school", "student-profile", who?.id],
    queryFn: () => api.get("/api/v1/school/students/{id}/profile", { params: { id: who!.id } }),
    enabled: !!who,
  });
  const master = profile.data?.house_master ?? false;
  const head = master && (profile.data?.head_of_house ?? false);
  const pick = (s: FoundStudent) => { setWho(s); setApprove(false); setSign(false); };
  const ok = !!who && who.in_house && !!from && !!to && to >= from && !!reason.trim();
  const ask = useMutation({
    mutationFn: () => api.post("/api/v1/school/exeats", { student_id: who!.id, leaving_on: from, returning_on: to, reason: reason.trim(),
      ...(master && approve ? { approve: true } : {}), ...(head && approve && sign ? { sign: true } : {}) }),
    onSuccess: (e) => {
      toast(e.status === "signed" ? "Asked, approved and signed" : e.status === "approved" ? "Asked and approved" : "Asked. The house master is told.");
      setWho(null); setReason(""); setTo("");
      qc.invalidateQueries({ queryKey: ["school", "exeats"] });
    },
    onError: (e) => toast(errText(e), { error: true }),
  });
  return (
    <View>
      <Card style={{ marginHorizontal: gutter, marginBottom: 14, gap: 10 }}>
        <Text style={st.formTitle}>Ask for leave for a student</Text>
        {who ? (
          <View style={st.chosen}>
            <View style={{ flex: 1 }}>
              <Text style={st.who}>{who.name}</Text>
              <Text style={st.meta}>{[who.admission_no, who.class].filter(Boolean).join(" · ")}</Text>
            </View>
            <Button small label="Change" onPress={() => setWho(null)} testID="leave-change-student" />
          </View>
        ) : <StudentSearch onPick={pick} testID="leave-student" />}
        {who && !who.in_house ? <Note tone="warn" text="This student is in no house, so nobody can approve their leave. The office puts them in one on the website." /> : null}
        {who && who.in_house ? (
          <>
            <DatePicker label="Leaving on" value={from} min={today()} onChange={(d) => { setFrom(d); if (to && to < d) setTo(""); }} testID="staff-leave-from" />
            <DatePicker label="Back on" value={to} min={from || today()} placeholder="Choose the day back" onChange={setTo} testID="staff-leave-to" />
            <TextInput value={reason} onChangeText={setReason} placeholder="Why they are going home" placeholderTextColor={colors.subtle} multiline maxLength={500}
              style={[st.input, { height: 80, paddingTop: 10 }]} accessibilityLabel="Reason" />
            {master ? <Chip label="Approve it too: I am their house master" on={approve} onPress={() => { setApprove(!approve); if (approve) setSign(false); }} /> : null}
            {head && approve ? <Chip label="Sign it too: I head their house" on={sign} onPress={() => setSign(!sign)} /> : null}
            <Button kind="primary" label={master && approve ? (head && sign ? "Ask, approve and sign" : "Ask and approve") : "Ask"} icon="send"
              busy={ask.isPending} disabled={!ok} onPress={() => ask.mutate()} testID="staff-leave-ask" />
          </>
        ) : null}
      </Card>
      {(recent.data ?? []).length ? <SectionTitle title="Leave at the school" /> : null}
      {(recent.data ?? []).map((e) => (
        <Card key={e.id} style={{ marginHorizontal: gutter, marginBottom: 10, gap: 4 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={st.who}>{e.student}</Text>
            <LeaveBadges e={e} />
          </View>
          <Text style={st.days}>{`${shortDate(e.leaving_on)} to ${shortDate(e.returning_on)}`}</Text>
          <Text style={st.meta}>{[e.house, e.reason].filter(Boolean).join(" · ")}</Text>
          {gateTimes(e) ? <Text style={st.meta}>{gateTimes(e)}</Text> : null}
          {e.gate_note ? <Text style={st.meta}>{e.gate_note}</Text> : null}
          {(e.can ?? []).length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
              {(e.can ?? []).map((p) => (
                <Button key={p} small kind={p === "refuse" ? "quiet" : "primary"} label={STEP[p] ?? p} disabled={step.isPending}
                  onPress={() => step.mutate({ id: e.id, step: p })} testID={`leave-${p}-${e.id}`} />
              ))}
            </View>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  chosen: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12 },
  formTitle: { color: colors.text, fontSize: 17, fontWeight: "800" },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, height: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input, textAlignVertical: "top" },
  who: { color: colors.text, fontSize: 16, fontWeight: "700" },
  days: { color: colors.text, fontSize: 15 },
  meta: { color: colors.muted, fontSize: 14 },
}));
