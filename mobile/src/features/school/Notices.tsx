// The Notices tab: what the office posted for this person (GET
// /school/announcements: students, parents or staff), when next term
// begins, and the school's events with their photographs (GET
// /school/events). The office posts a notice from here (NoticeNew).
import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, headersFor, urlOf } from "@/api/client";
import { DatePicker } from "@/components/DatePicker";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Button, Card, Chip, Empty, ErrorBox, Group, Loading, Note, Row, SectionTitle, Segmented, useToast } from "@/components/ui";
import { useConfirmLeave } from "@/lib/confirmLeave";
import { useSchoolRoles } from "@/lib/roles";
import { usePageRoom } from "@/lib/page";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { shortDate, today } from "./calendar";
import { errText } from "./hooks";

const AUDIENCE: Record<string, string> = { students: "Students", parents: "Parents", staff: "Staff" };

export function Notices() {
  const colors = useColors();
  const st = useSt();
  const roles = useSchoolRoles();
  const [tab, setTab] = useState<"notices" | "events">("notices");
  // The office reads every current notice it posted, whoever it is for (the
  // website's all=true, past ones left out here): without it a notice for
  // students and parents vanished from the principal's list the moment it
  // was posted, as if posting had failed.
  const all = roles.office;
  const notices = useQuery({ queryKey: all ? ["school", "notices", "all"] : ["school", "notices"], queryFn: () => api.get("/api/v1/school/announcements", { query: all ? { all: true } : {} }) });
  const events = useQuery({ queryKey: ["school", "events"], queryFn: () => api.get("/api/v1/school/events", { query: { limit: 30 } }), enabled: tab === "events" });
  const list = (notices.data?.announcements ?? []).filter((a) => !a.expired);
  const r = notices.data?.resumption;
  return (
    <Screen title="Notices" back={false} refreshing={notices.isRefetching || events.isRefetching} onRefresh={() => { notices.refetch(); if (tab === "events") events.refetch(); }} testID="notices">
      <View style={{ paddingHorizontal: gutter, marginBottom: 14 }}>
        <Segmented value={tab} options={[["notices", "Notices"], ["events", "Events"]]} onChange={setTab} />
      </View>
      {tab === "notices" ? (
        <>
          {roles.office ? <Button kind="primary" icon="plus" label="Post a notice" onPress={() => router.push("/school/notice-new")} style={{ marginHorizontal: gutter, marginBottom: 14 }} /> : null}
          {/* resumes_on is when school resumes after the current term (r.term):
              the next term's first day. It read "Second Term, 2026/2027,
              begins on 18 Jan 2027" in the second term (cloud test
              2026-11-20), as the website's Home does not. */}
          {r?.resumes_on ? <Note tone="ok" text={`Next term begins ${shortDate(r.resumes_on)}.`} style={{ marginHorizontal: gutter, marginBottom: 12 }} /> : null}
          {notices.isPending ? <Loading /> : null}
          {notices.error ? <ErrorBox message={errText(notices.error)} onRetry={() => notices.refetch()} /> : null}
          {notices.data && !list.length ? <Empty icon="bell" title="No notices" /> : null}
          {list.map((a) => (
            <Card key={a.id} style={{ marginHorizontal: gutter, marginBottom: 12, gap: 6 }}>
              <Text style={st.title}>{a.title}</Text>
              {a.body ? <MathText text={a.body} style={{ fontSize: 15.5, lineHeight: 22, color: colors.text }} selectable /> : null}
              <View style={st.metaRow}>
                <Text style={st.meta}>{`${a.posted_by} · ${shortDate(a.posted_at)}`}</Text>
                {roles.office ? <Text style={st.meta}>{(a.audience ?? []).map((x) => AUDIENCE[x] ?? x).join(", ")}</Text> : null}
              </View>
            </Card>
          ))}
        </>
      ) : (
        <>
          {events.isPending ? <Loading /> : null}
          {events.error ? <ErrorBox message={errText(events.error)} onRetry={() => events.refetch()} /> : null}
          {events.data && !events.data.length ? <Empty icon="calendar" title="No events yet" /> : null}
          {(events.data ?? []).length ? (
            <Group>
              {(events.data ?? []).map((e, i, all) => (
                <Row key={e.id} icon="calendar" title={e.title} last={i === all.length - 1}
                  sub={`${shortDate(e.held_on)}${e.photos ? ` · ${e.photos} photo${e.photos === 1 ? "" : "s"}` : ""}`}
                  onPress={() => router.push({ pathname: "/school/event/[id]", params: { id: String(e.id) } })} />
              ))}
            </Group>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/** One event: what happened, its photographs in a grid, its documents. */
export function EventDetail({ id }: { id: number }) {
  const colors = useColors();
  const st = useSt();
  const { width } = usePageRoom();
  const q = useQuery({ queryKey: ["school", "event", id], queryFn: () => api.get("/api/v1/school/events/{id}", { params: { id } }) });
  const e = q.data;
  const photos = (e?.files ?? []).filter((f) => f.kind === "photo");
  const docs = (e?.files ?? []).filter((f) => f.kind === "document");
  const size = (width - gutter * 2 - 8) / 3;
  return (
    <Screen title={e?.title ?? "Event"} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {e ? (
        <>
          <Text style={[st.meta, { paddingHorizontal: gutter }]}>{shortDate(e.held_on)}</Text>
          {e.description ? <MathText text={e.description} style={{ fontSize: 16, lineHeight: 23, color: colors.text }} containerStyle={{ paddingHorizontal: gutter, marginTop: 8 }} selectable /> : null}
          {photos.length ? (
            <View style={st.grid}>
              {photos.map((f) => {
                const uri = urlOf(f.src || f.url);
                return <Image key={f.id} source={{ uri, headers: headersFor(uri) }} style={{ width: size, height: size, borderRadius: 8, backgroundColor: colors.well }} contentFit="cover" accessibilityLabel={f.caption || "Photo"} />;
              })}
            </View>
          ) : null}
          {docs.length ? <><SectionTitle title="Documents" /><Group>{docs.map((f, i) => <Row key={f.id} icon="doc" title={f.filename} last={i === docs.length - 1} />)}</Group></> : null}
        </>
      ) : null}
    </Screen>
  );
}

/** The office posts a notice: to whom, the title, what it says, until when. */
export function NoticeNew() {
  const colors = useColors();
  const st = useSt();
  const toast = useToast();
  const qc = useQueryClient();
  const [aud, setAud] = useState<string[]>(["students", "parents"]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [until, setUntil] = useState("");
  const ok = !!title.trim() && aud.length > 0;
  const bodyBox = useRef<TextInput>(null);
  // Back with words typed asks first; once posted, nothing is lost, so the
  // screen closes (after the render that says so, which Back then reads).
  const [posted, setPosted] = useState(false);
  useConfirmLeave(!posted && !!(title.trim() || body.trim()));
  useEffect(() => { if (posted) router.back(); }, [posted]);
  const post = useMutation({
    mutationFn: () => api.post("/api/v1/school/announcements", { audience: aud, title: title.trim(), body: body.trim() || undefined, until: until.trim() || undefined }),
    onSuccess: () => { toast("Posted"); qc.invalidateQueries({ queryKey: ["school", "notices"] }); setPosted(true); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const toggle = (a: string) => setAud(aud.includes(a) ? aud.filter((x) => x !== a) : [...aud, a]);
  return (
    <Screen title="Post a notice">
      <Card style={{ marginHorizontal: gutter, gap: 10 }}>
        <Text style={st.label}>For</Text>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          {Object.entries(AUDIENCE).map(([k, v]) => <Chip key={k} label={v} on={aud.includes(k)} onPress={() => toggle(k)} />)}
        </View>
        <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={colors.subtle} style={st.input} accessibilityLabel="Title"
          returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => bodyBox.current?.focus()} testID="notice-title" />
        <TextInput ref={bodyBox} value={body} onChangeText={setBody} testID="notice-body" placeholder="The notice" placeholderTextColor={colors.subtle} multiline style={[st.input, { height: 140, paddingTop: 10, textAlignVertical: "top" }]} accessibilityLabel="The notice" />
        <DatePicker label="Show until" value={until} onChange={setUntil} min={today()} placeholder="Optional: until it is taken down" clearable testID="notice-until" />
        <Button kind="primary" label="Post" icon="send" busy={post.isPending} disabled={!ok} onPress={() => post.mutate()} />
      </Card>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  title: { color: colors.text, fontSize: 17.5, fontWeight: "800" },
  metaRow: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 2 },
  meta: { color: colors.muted, fontSize: 13.5 },
  label: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, height: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 4, paddingHorizontal: gutter, marginTop: 16 },
}));
