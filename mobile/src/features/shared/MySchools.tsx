// The schools part of the account, as the website's account page has it
// (web/src/account/AccountPage.tsx and LinkRequests.tsx): schools asking to
// link this account (as a student, or a parent of one) or to add it to
// their staff, each accepted or declined here; then the person's schools,
// children and school records (GET /auth/me/schools).
//
// A school links at once only an account it made itself; anybody else's is
// linked only when its owner accepts, so a school can never take an account
// over by typing its address. A linked student is what opens My school's
// questions in Prep, so a learner must be able to accept on the phone.
import { Linking, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { Badge, Button, Card, Group, Note, Row, SectionTitle, useText, useToast } from "@/components/ui";
import { gutter } from "@/lib/theme";
import { roleWords, statusWords } from "../../../../web/src/account/words";

type S = components["schemas"];
type LinkRequest = S["LinkRequestView"];
type StaffRequest = S["MyStaffRequest"];

export const MY_SCHOOLS = ["me", "schools"] as const;

export const useMySchools = () => useQuery({ queryKey: MY_SCHOOLS, queryFn: () => api.get("/api/v1/auth/me/schools"), staleTime: 60_000 });

/** "as the student Ada Okafor", "as a parent of Ada Okafor". */
export function linkWords(r: Pick<LinkRequest, "role" | "student">): string {
  return r.role === "parent" ? `as a parent of ${r.student}` : `as the student ${r.student}`;
}

/** "as a teacher", "as a teacher and house master", "as staff". */
export function staffWords(roles: readonly string[]): string {
  const names = roles.map((r) => roleWords(r).toLowerCase());
  if (names.length === 0) return "as staff";
  const last = names.pop()!;
  const all = names.length ? `${names.join(", ")} and ${last}` : last;
  return `as ${/^[aeiou]/.test(all) ? "an" : "a"} ${all}`;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Only the requests: shown at the top of More too, where they are seen. */
export function SchoolRequests() {
  const q = useMySchools();
  const qc = useQueryClient();
  const toast = useToast();
  const text = useText();
  const answer = useMutation({
    mutationFn: async (a: { kind: "link" | "staff"; id: number; yes: boolean }) => {
      if (a.kind === "link") {
        if (a.yes) return api.post("/api/v1/auth/me/link-requests/{id}/accept", {}, { params: { id: a.id } });
        await api.del("/api/v1/auth/me/link-requests/{id}", { params: { id: a.id } });
      } else {
        if (a.yes) return api.post("/api/v1/auth/me/staff-requests/{id}/accept", {}, { params: { id: a.id } });
        await api.del("/api/v1/auth/me/staff-requests/{id}", { params: { id: a.id } });
      }
      return null;
    },
    onSuccess: (data, a) => {
      // Accepting answers with the account's schools afresh: the new school
      // or child shows at once. My school's questions may have opened too.
      if (data) qc.setQueryData(MY_SCHOOLS, data);
      else qc.invalidateQueries({ queryKey: MY_SCHOOLS });
      qc.invalidateQueries({ queryKey: ["prep", "schools"] });
      toast(a.yes ? "Accepted" : "Declined. Nothing was linked.");
    },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  const links = q.data?.requests ?? [];
  const staff = q.data?.staff_requests ?? [];
  if (!links.length && !staff.length) return null;
  const busy = (kind: string, id: number) => answer.isPending && answer.variables?.kind === kind && answer.variables.id === id;
  const item = (kind: "link" | "staff", r: LinkRequest | StaffRequest, line: string) => (
    <Card key={`${kind}${r.id}`} style={{ gap: 10, marginHorizontal: gutter, marginBottom: 10 }} testID={`request-${kind}-${r.id}`}>
      <Text style={text.h2}>{r.school}</Text>
      <Text style={text.muted}>{`Asks ${line}${r.requested_by ? `, asked by ${r.requested_by}` : ""}, on ${day(r.requested_at)}.`}</Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button small kind="primary" icon="check" label="Accept" style={{ flex: 1 }} busy={busy(kind, r.id) && answer.variables?.yes} disabled={answer.isPending}
          onPress={() => answer.mutate({ kind, id: r.id, yes: true })} testID={`accept-${kind}-${r.id}`} />
        <Button small icon="x" label="Decline" style={{ flex: 1 }} busy={busy(kind, r.id) && !answer.variables?.yes} disabled={answer.isPending}
          onPress={() => answer.mutate({ kind, id: r.id, yes: false })} testID={`decline-${kind}-${r.id}`} />
      </View>
    </Card>
  );
  return (
    <View testID="school-requests">
      <SectionTitle title="Schools asking for you" />
      {links.map((r) => item("link", r, `to link you ${linkWords(r)}`))}
      {staff.map((r) => item("staff", r, `you to join its staff ${staffWords(r.roles ?? [])}`))}
      <Note style={{ marginHorizontal: gutter }} text="Nothing is linked until you accept. If you don't know the school, decline: it sees nothing of your account." />
    </View>
  );
}

/** The account's schools, children and records, with the requests above them. */
export function MySchools() {
  const q = useMySchools();
  const text = useText();
  const d = q.data;
  const open = (address: string) => { Linking.openURL(`https://${address}/`).catch(() => {}); };
  return (
    <>
      <SchoolRequests />
      <SectionTitle title="Your schools" />
      {!d ? null : (d.schools ?? []).length === 0 ? (
        <Text style={[text.muted, { paddingHorizontal: gutter }]}>You are in no school on danitex.</Text>
      ) : (
        <Group>
          {(d.schools ?? []).map((s, i, all) => (
            <Row key={s.school_id} icon="school" title={s.name} sub={(s.roles ?? []).map(roleWords).join(", ")} last={i === all.length - 1}
              onPress={() => open(s.address)} testID={`my-school-${s.school_id}`} />
          ))}
        </Group>
      )}
      {d && (d.children ?? []).length ? (
        <>
          <SectionTitle title="Your children" />
          <Group>
            {(d.children ?? []).map((c, i, all) => (
              <Row key={`${c.school_id}-${c.student_id}`} icon="user" title={c.name} last={i === all.length - 1}
                sub={`${c.school} · ${c.admission_no} · ${statusWords(c.status)}${c.danitex_id ? ` · ${c.danitex_id}` : ""}`} onPress={() => open(c.address)} />
            ))}
          </Group>
        </>
      ) : null}
      {d && (d.records ?? []).length ? (
        <>
          <SectionTitle title="Your school records" />
          <Group>
            {(d.records ?? []).map((r, i, all) => (
              <Row key={`${r.school_id}-${r.admission_no}`} icon="doc" title={r.school} sub={r.admission_no} last={i === all.length - 1}
                right={<Badge tone={r.status === "active" ? "ok" : "neutral"} label={statusWords(r.status)} />} />
            ))}
          </Group>
        </>
      ) : null}
    </>
  );
}
