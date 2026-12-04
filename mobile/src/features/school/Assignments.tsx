// Assignments. A teacher's view of one class (GET /school/arms/{id}/assignments)
// with posting new work (POST /school/assignments); a student's or parent's
// view of what was set (GET /school/assignments/mine), where a student
// writes and hands in their answer (PUT /school/assignments/{id}/submission)
// with photos of their exercise book or a PDF attached (POST
// .../submission/files): on a phone the camera is the natural way to hand
// in written work. A diagram can be drawn instead (PUT .../submission/
// drawings/{key}): drawn on the phone, sent as one small picture with its
// strokes, changed until the work is marked. Marking stays on the website:
// a bigger job than a phone suits.
import { useEffect, useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { Assignment } from "@/api/school";
import { Icon } from "@/components/Icon";
import { DatePicker } from "@/components/DatePicker";
import { MathText } from "@/components/MathText";
import { Drawings } from "@/features/drawing/Drawings";
import { fromRows } from "@/features/drawing/local";
import { LIMITS, type Drawing } from "@/features/drawing/model";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Chip, Empty, ErrorBox, Loading, SectionTitle, Segmented, useToast } from "@/components/ui";
import { useConfirmLeave, useConfirmLeaveGroup } from "@/lib/confirmLeave";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { shortDate, today } from "./calendar";
import { fileProblem, size } from "./fileRules";
import { pickFile, type PickWay } from "./files";
import { fileForm } from "@/lib/uploadFile";
import { errText } from "./hooks";
import { openFile } from "./pdf";
import { type PostSubject } from "./assignmentSubjects";

const KIND: Record<Assignment["kind"], string> = { classwork: "Classwork", holiday: "Holiday", project: "Project" };
const SUB: Record<string, [string, "neutral" | "info" | "ok" | "warn" | "brand"]> = {
  none: ["Not started", "neutral"], draft: ["Draft", "warn"], handed_in: ["Handed in", "info"], marked: ["Marked", "ok"], returned: ["Returned", "brand"],
};

function AssignmentCard({ a, children }: { a: Assignment; children?: React.ReactNode }) {
  const colors = useColors();
  const st = useSt();
  const overdue = !!a.due_on && a.due_on < today() && (!a.submission || a.submission.status === "none" || a.submission.status === "draft");
  return (
    <Card style={{ marginHorizontal: gutter, marginBottom: 12, gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        <Badge label={KIND[a.kind]} tone="brand" />
        {a.subject ? <Badge label={a.subject} /> : null}
        {a.due_on ? <Badge label={`Due ${shortDate(a.due_on)}`} tone={overdue ? "danger" : "neutral"} /> : null}
      </View>
      <Text style={st.title}>{a.title}</Text>
      {a.body ? <MathText text={a.body} style={{ fontSize: 15, lineHeight: 21, color: colors.text }} selectable /> : null}
      <Text style={st.meta}>{`${a.posted_by} · ${shortDate(a.posted_at)}${a.out_of ? ` · out of ${a.out_of}` : ""}`}</Text>
      {children}
    </Card>
  );
}

/** A teacher's class: what was set, and Post work. */
export function ArmAssignments({ armId, sessionId, subjects = [] }: { armId: number; sessionId: number; subjects?: readonly PostSubject[] }) {
  const colors = useColors();
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["school", "arm-assignments", armId, sessionId], queryFn: () => api.get("/api/v1/school/arms/{id}/assignments", { params: { id: armId }, query: { session_id: sessionId } }) });
  const [kind, setKind] = useState<Assignment["kind"]>("classwork");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [due, setDue] = useState("");
  const [open, setOpen] = useState(false);
  // The subject it is for (0: the whole class); a subject teacher's first
  // subject here to begin with.
  const [subject, setSubject] = useState(subjects[0]?.id ?? 0);
  // Back with work half written asks first (lib/confirmLeave); Cancel is
  // the way to drop it on purpose.
  useConfirmLeave(open && !!(title.trim() || body.trim()));
  const post = useMutation({
    mutationFn: () => api.post("/api/v1/school/assignments", { arm_id: armId, session_id: sessionId, kind, title: title.trim(), body: body.trim() || undefined, due_on: due.trim() || undefined, class_subject_id: subject || undefined }),
    onSuccess: () => { toast("Posted"); setTitle(""); setBody(""); setDue(""); setOpen(false); qc.invalidateQueries({ queryKey: ["school", "arm-assignments", armId] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  return (
    <Screen title={q.data ? `Assignments · ${q.data.class}` : "Assignments"} refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data?.can_post ? (
        open ? (
          <Card style={{ marginHorizontal: gutter, marginBottom: 12, gap: 10 }}>
            <Segmented value={kind} options={[["classwork", "Classwork"], ["holiday", "Holiday"], ["project", "Project"]]} onChange={setKind} />
            {subjects.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {subjects.map((s) => <Chip key={s.id} label={s.name} on={subject === s.id} onPress={() => setSubject(s.id)} testID={`post-subject-${s.id}`} />)}
                <Chip label="Whole class" on={subject === 0} onPress={() => setSubject(0)} testID="post-subject-none" />
              </View>
            ) : null}
            <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={colors.subtle} style={st.input} accessibilityLabel="Title" />
            <TextInput value={body} onChangeText={setBody} placeholder="What to do" placeholderTextColor={colors.subtle} multiline style={[st.input, { minHeight: 100, textAlignVertical: "top" }]} accessibilityLabel="What to do" />
            <DatePicker label="Due" value={due} onChange={setDue} min={today()} placeholder="Optional" clearable testID="assignment-due" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="Cancel" onPress={() => setOpen(false)} style={{ flex: 1 }} />
              <Button kind="primary" label="Post" icon="send" busy={post.isPending} disabled={!title.trim()} onPress={() => post.mutate()} style={{ flex: 1 }} />
            </View>
          </Card>
        ) : <Button kind="primary" label="Post work" icon="plus" onPress={() => setOpen(true)} style={{ marginHorizontal: gutter, marginBottom: 12 }} />
      ) : null}
      {q.data && (q.data.assignments ?? []).length === 0 ? <Empty icon="clipboard" title="Nothing set yet" /> : null}
      {(q.data?.assignments ?? []).map((a) => <AssignmentCard key={a.id} a={a} />)}
    </Screen>
  );
}

/** A student's (or each of a parent's children's) assignments. */
export function MyAssignments() {
  const st = useSt();
  const q = useQuery({ queryKey: ["school", "assignments", "mine"], queryFn: () => api.get("/api/v1/school/assignments/mine") });
  const people = q.data ?? [];
  // Back with an answer typed and not saved asks first, once for the page
  // (each answer box reports, lib/confirmLeave).
  const unsaved = useConfirmLeaveGroup();
  return (
    <Screen title="Assignments" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && people.every((p) => (p.assignments ?? []).length === 0) ? <Empty icon="clipboard" title="Nothing set" /> : null}
      {people.map((p) => (
        <View key={p.student_id}>
          {people.length > 1 || !p.own ? <SectionTitle title={`${p.student} · ${p.class}`} /> : null}
          {(p.assignments ?? []).map((a) => (
            <AssignmentCard key={a.id} a={a}>
              {a.submission ? (
                <View style={{ gap: 8, marginTop: 4 }}>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Badge label={SUB[a.submission.status]?.[0] ?? a.submission.status} tone={SUB[a.submission.status]?.[1] ?? "neutral"} />
                    {a.submission.score != null ? <Badge label={`${a.submission.score}${a.out_of ? ` / ${a.out_of}` : ""}`} tone="ok" /> : null}
                    {a.submission.late ? <Badge label="Late" tone="warn" /> : null}
                  </View>
                  {a.submission.comment ? <Text style={st.meta}>{`Teacher: ${a.submission.comment}`}</Text> : null}
                  {p.own ? <Answer a={a} onUnsaved={unsaved} /> : <><Files a={a} canChange={false} /><WorkDrawings a={a} canChange={false} /></>}
                </View>
              ) : null}
            </AssignmentCard>
          ))}
        </View>
      ))}
    </Screen>
  );
}

/** Whether the student's work shows as a form to change: not started or a
 * draft. Handed-in work is shown as handed in, and marked work ("marked",
 * or "returned" once the mark is given back) the API refuses to change. */
export function submissionEditable(status: string): boolean {
  return status === "none" || status === "draft";
}

/** The student's own answer, written here and handed in. */
function Answer({ a, onUnsaved }: { a: Assignment; onUnsaved: (key: string, dirty: boolean) => void }) {
  const colors = useColors();
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const sub = a.submission!;
  const [text, setText] = useState(sub.body);
  // "Returned" is a mark given back, not work sent back to redo: the editor,
  // its files' remove buttons and Hand in were shown under the mark, and
  // each tap was refused (409).
  const editable = submissionEditable(sub.status);
  // Unsaved: what is in the box is not what the school has.
  const dirty = editable && text !== sub.body;
  useEffect(() => { onUnsaved(`answer-${a.id}`, dirty); }, [onUnsaved, a.id, dirty]);
  useEffect(() => () => onUnsaved(`answer-${a.id}`, false), [onUnsaved, a.id]);
  const save = useMutation({
    mutationFn: (hand: boolean) => api.put("/api/v1/school/assignments/{id}/submission", { body: text, hand_in: hand }, { params: { id: a.id } }),
    onSuccess: (_d, hand) => { toast(hand ? "Handed in" : "Draft saved"); qc.invalidateQueries({ queryKey: ["school", "assignments", "mine"] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  if (!editable) return <>{sub.body ? <Text style={st.answer}>{sub.body}</Text> : null}<Files a={a} canChange={false} /><WorkDrawings a={a} canChange={false} /></>;
  return (
    <>
      <TextInput value={text} onChangeText={setText} multiline placeholder="Your answer" placeholderTextColor={colors.subtle}
        style={[st.input, { minHeight: 90, textAlignVertical: "top" }]} accessibilityLabel="Your answer" />
      <Files a={a} canChange />
      <WorkDrawings a={a} canChange />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button small label="Save draft" onPress={() => save.mutate(false)} disabled={save.isPending} style={{ flex: 1 }} />
        <Button small kind="primary" label="Hand in" icon="send" busy={save.isPending} disabled={!text.trim() && !(sub.files ?? []).length && !(sub.drawings ?? []).length} onPress={() => save.mutate(true)} style={{ flex: 1 }} />
      </View>
    </>
  );
}

/** The files with a piece of work: each opens (the phone's viewer, with
 * this phone's token), the student's own come off again before marking, and
 * Camera, Photos and PDF add more, up to the API's five. */
function Files({ a, canChange }: { a: Assignment; canChange: boolean }) {
  const colors = useColors();
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const files = a.submission?.files ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ["school", "assignments", "mine"] });
  const add = useMutation({
    mutationFn: async (way: PickWay) => {
      const f = await pickFile(way, `work-${a.id}`);
      if (!f) return false;
      const problem = fileProblem(f, files.length);
      if (problem) throw new Error(problem);
      await api.upload("/api/v1/school/assignments/{id}/submission/files", await fileForm(f), { params: { id: a.id } });
      return true;
    },
    onSuccess: (added) => { if (added) { toast("Added to your work"); refresh(); } },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const remove = useMutation({
    mutationFn: (fileId: number) => api.del("/api/v1/school/assignments/{id}/submission/files/{file_id}", { params: { id: a.id, file_id: fileId } }),
    onSuccess: () => { toast("Taken off"); refresh(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const open = (f: (typeof files)[number]) => openFile(f.url, f.filename, f.content_type).catch((e) => toast(errText(e), { error: true }));
  if (!files.length && !canChange) return null;
  return (
    <View style={{ gap: 6 }}>
      {files.map((f) => (
        <View key={f.id} style={st.file}>
          <Pressable onPress={() => open(f)} style={st.fileOpen} accessibilityRole="button" accessibilityLabel={`Open ${f.filename}`}>
            <Icon name={f.content_type === "application/pdf" ? "doc" : "camera"} size={20} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={st.fileName} numberOfLines={1}>{f.filename}</Text>
              <Text style={st.meta}>{size(f.bytes)}</Text>
            </View>
          </Pressable>
          {canChange ? (
            <Pressable onPress={() => remove.mutate(f.id)} disabled={remove.isPending} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Take off ${f.filename}`}>
              <Icon name="x" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      ))}
      {canChange && files.length < 5 ? (
        // Each as wide as its label, the rest of the row shared out, and
        // onto a second line when they do not fit: three equal thirds cut
        // "Camera" to "Came…" at the normal text size on an Android phone
        // (cloud test 2026-11-21).
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {Platform.OS !== "web" ? <Button small icon="camera" label="Camera" busy={add.isPending && add.variables === "camera"} disabled={add.isPending} onPress={() => add.mutate("camera")} style={{ flexGrow: 1 }} testID="add-camera" /> : null}
          <Button small icon="upload" label="Photos" busy={add.isPending && add.variables === "library"} disabled={add.isPending} onPress={() => add.mutate("library")} style={{ flexGrow: 1 }} />
          <Button small icon="doc" label="PDF" busy={add.isPending && add.variables === "pdf"} disabled={add.isPending} onPress={() => add.mutate("pdf")} style={{ flexGrow: 1 }} />
        </View>
      ) : null}
    </View>
  );
}

/** The drawings in a piece of work: saved as each is drawn, as a file is
 * attached (no outbox: assignment work is written online, unlike an exam
 * that must carry on through a dropped connection). */
function WorkDrawings({ a, canChange }: { a: Assignment; canChange: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const items = fromRows(a.submission?.drawings);
  const refresh = () => qc.invalidateQueries({ queryKey: ["school", "assignments", "mine"] });
  const save = useMutation({
    mutationFn: (v: { key: string; drawing: Drawing; png: string }) => api.put("/api/v1/school/assignments/{id}/submission/drawings/{key}",
      { image: v.png, strokes: v.drawing, saved_at: new Date().toISOString() }, { params: { id: a.id, key: v.key } }),
    onSuccess: () => { toast("Drawing saved"); refresh(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  const remove = useMutation({
    mutationFn: (key: string) => api.del("/api/v1/school/assignments/{id}/submission/drawings/{key}", { params: { id: a.id, key } }),
    onSuccess: () => { toast("Taken off"); refresh(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  return (
    <Drawings items={items} max={LIMITS.perWork} disabled={!canChange || save.isPending || remove.isPending} picture testIDPrefix="work-drawing"
      onSave={(key, drawing, png) => { if (png) save.mutate({ key, drawing, png }); }} onRemove={(key) => remove.mutate(key)} />
  );
}

const useSt = makeStyles((colors) => ({
  file: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, backgroundColor: colors.well },
  fileOpen: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  fileName: { color: colors.text, fontSize: 15, fontWeight: "600" },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  meta: { color: colors.muted, fontSize: 13.5 },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  answer: { color: colors.text, fontSize: 15, backgroundColor: colors.well, borderRadius: 10, padding: 10 },
}));
