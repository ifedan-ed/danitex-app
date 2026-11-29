// Starting a study group, or changing one (?id=, for its owner and admins:
// the website's /forums/groups/new and /forums/groups/:id/edit,
// web/src/forum/GroupFormPage.tsx): a name, what it is for, public (anyone
// joins at once) or private (by invite code, or asking), the exam it works
// towards, how many may join, up to five subjects, and the goal and
// schedule members see at the top (Markdown with maths). Checked as the
// server checks it before it is sent (features/learn/forum groupProblems).
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Button, Chip, ErrorBox, Loading, Note, Segmented, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useSubjects, useTargets } from "@/features/prep/hooks";
import { groupProblems } from "@/features/learn/forum";

type Form = { name: string; description: string; visibility: "public" | "private"; exam_target_id: number; max_members: string; subject_ids: number[]; goal_note: string };

export default function GroupForm() {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const id = Number(useLocalSearchParams<{ id?: string }>().id ?? 0);
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["forums", "me"], queryFn: () => api.get("/api/v1/forums/me"), staleTime: 30_000 });
  const group = useQuery({ queryKey: ["forums", "group", id], queryFn: () => api.get("/api/v1/forums/groups/{id}", { params: { id } }), enabled: id > 0 });
  const subjects = useSubjects();
  const targets = useTargets();
  const limit = me.data?.limits.group_members_limit ?? 50;
  const [f, setF] = useState<Form | null>(id > 0 ? null : { name: "", description: "", visibility: "private", exam_target_id: 0, max_members: "", subject_ids: [], goal_note: "" });
  // A changed group's form is filled once, from the group as it is. Set
  // while drawing (React's way to follow new data), not in an effect, which
  // drew the screen once more for nothing.
  const g = group.data;
  if (g && !f) {
    setF({ name: g.name, description: g.description, visibility: g.visibility, exam_target_id: g.exam_target_id ?? 0, max_members: String(g.max_members),
      subject_ids: (g.subjects ?? []).map((s) => s.id), goal_note: g.goal_note });
  }
  // A new group's size starts at the server's default for one.
  if (id === 0 && f && f.max_members === "" && me.data) setF({ ...f, max_members: String(me.data.limits.group_max_members) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<Form>) => setF((x) => (x ? { ...x, ...patch } : x));
  const max = Number(f?.max_members || 0);
  const issues = f ? groupProblems({ name: f.name, max_members: max, subject_ids: f.subject_ids }, limit) : [];
  const save = async () => {
    if (!f) return;
    setBusy(true); setError("");
    const body = { name: f.name.trim(), description: f.description.trim(), visibility: f.visibility, exam_target_id: f.exam_target_id, max_members: max,
      subject_ids: f.subject_ids, goal_note: f.goal_note };
    try {
      const r = id > 0 ? await api.put("/api/v1/forums/groups/{id}", body, { params: { id } }) : await api.post("/api/v1/forums/groups", body);
      qc.invalidateQueries({ queryKey: ["forums", "groups"] });
      qc.invalidateQueries({ queryKey: ["forums", "group", r.id] });
      if (id > 0) router.back();
      else router.replace(`/forums/group/${r.id}`);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const toggle = (sid: number) => f && set({ subject_ids: f.subject_ids.includes(sid) ? f.subject_ids.filter((x) => x !== sid) : [...f.subject_ids, sid] });
  const exams = (targets.data ?? []).filter((t) => t.kind === "exam");
  if (id > 0 && group.error) return <Screen title="Change the group"><View style={{ paddingHorizontal: gutter }}><ErrorBox message={group.error.message} onRetry={() => group.refetch()} /></View></Screen>;
  return (
    <Screen title={id > 0 ? "Change the group" : "Start a group"}>
      {!f ? <Loading /> : (
        <View style={{ paddingHorizontal: gutter, gap: 12 }}>
          {error ? <ErrorBox message={error} /> : null}
          <Text style={text.label}>Name</Text>
          <TextInput value={f.name} onChangeText={(v) => set({ name: v })} style={st.input} placeholder="e.g. SS3 Physics, Lagos" placeholderTextColor={colors.subtle} maxLength={80}
            accessibilityLabel="Name" testID="group-name" />
          <Text style={text.label}>What it is for</Text>
          <TextInput value={f.description} onChangeText={(v) => set({ description: v })} style={[st.input, st.tall]} multiline maxLength={1000}
            placeholder="Working through past questions together before WAEC" placeholderTextColor={colors.subtle} accessibilityLabel="What it is for" />
          <Segmented value={f.visibility} options={[["private", "Private"], ["public", "Public"]]} onChange={(v) => set({ visibility: v })} />
          <Text style={text.small}>{f.visibility === "private"
            ? "People join with the group's invite code, or ask and you decide."
            : "Anyone signed in can read it and join at once."}</Text>
          <Text style={text.label}>Exam</Text>
          <View style={st.chips}>
            <Chip label="Any exam" on={f.exam_target_id === 0} onPress={() => set({ exam_target_id: 0 })} />
            {exams.map((t) => <Chip key={t.id} label={t.name} on={f.exam_target_id === t.id} onPress={() => set({ exam_target_id: t.id })} testID={`group-exam-${t.id}`} />)}
          </View>
          <Text style={text.label}>{`Most members (2 to ${limit})`}</Text>
          <TextInput value={f.max_members} onChangeText={(v) => set({ max_members: v.replace(/\D/g, "") })} style={st.input} keyboardType="number-pad" maxLength={4}
            accessibilityLabel="Most members" testID="group-max" />
          <Text style={text.label}>Subjects (up to five)</Text>
          <View style={st.chips}>
            {(subjects.data ?? []).map((s) => <Chip key={s.id} label={s.name} on={f.subject_ids.includes(s.id)} onPress={() => toggle(s.id)} testID={`group-subject-${s.id}`} />)}
          </View>
          <Text style={text.label}>Goal and schedule</Text>
          <TextInput value={f.goal_note} onChangeText={(v) => set({ goal_note: v })} style={[st.input, st.tall, { minHeight: 140 }]} multiline maxLength={4000}
            placeholder={"Goal: 280+ in UTME.\n\n- Sundays 7pm: one past paper\n- Wednesdays: mechanics"} placeholderTextColor={colors.subtle} accessibilityLabel="Goal and schedule" testID="group-goal" />
          {issues.length > 0 && f.name ? <Note tone="warn" text={issues.join(" ")} /> : null}
          <Button kind="primary" icon={id > 0 ? "check" : "users"} label={id > 0 ? "Save changes" : "Start the group"} busy={busy} disabled={issues.length > 0} onPress={save} testID="group-save" />
        </View>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  tall: { minHeight: 90, textAlignVertical: "top", paddingTop: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
