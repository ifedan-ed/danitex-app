// The Scores tab: a teacher's classes for this term (GET /schools/my-classes),
// each subject's mark sheet one tap away with how far along it is, then the
// arms they are form teacher of with the register, remarks and assignments.
// In the office's view the list is every class subject of the year, by
// class, with who teaches each (my-classes every=true): the office enters
// and corrects any class's marks, as on the website's Classes page, and a
// principal who teaches nothing used to find "No subjects yet" here.
//
// /scores?show=forms (Home's register tile, for a teacher of several form
// classes) opens scrolled to the form classes, which sit under every
// subject the teacher has.
import { useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View, type ScrollView } from "react-native";

import { Screen } from "@/components/Screen";
import { Badge, Bar, Empty, ErrorBox, Group, Loading, Row, SectionTitle } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { errText, useCalendar, useMyClasses } from "./hooks";
import { statusLabel, statusTone } from "./sheet";
import { subjectParam } from "./assignmentSubjects";

export function Scores() {
  const colors = useColors();
  const st = useSt();
  const b = useBrand();
  const cal = useCalendar();
  // The view's roles: an admin who also teaches sees their own subjects
  // in the staff view and every class in the office's.
  const office = useSchoolRoles().office;
  const mine = useMyClasses(cal.session?.id, cal.term?.id, office);
  const refresh = () => { cal.refetch(); mine.refetch(); };
  const subjects = mine.data?.subjects ?? [];
  const forms = mine.data?.form_arms ?? [];
  const sheetOf = (armId: number) => (mine.data?.sheets ?? []).find((s) => s.arm_id === armId);
  // Where the form classes are in the list, once drawn, for show=forms.
  const { show } = useLocalSearchParams<{ show?: string }>();
  const scroll = useRef<ScrollView>(null);
  const [formsAt, setFormsAt] = useState<number | null>(null);
  useEffect(() => {
    if (show !== "forms" || formsAt === null) return;
    scroll.current?.scrollTo({ y: Math.max(0, formsAt - 8), animated: false });
    // Spent: the tile tapped again later sets it again, and scrolls again.
    router.setParams({ show: undefined });
  }, [show, formsAt]);
  const open = (id: number) => router.push({ pathname: "/school/sheet/[id]", params: { id: String(id), term: String(cal.term!.id) } });
  // One row of a mark sheet: its status and how far along it is. The count
  // is "25/25" beside the bar: "25 of 25 done" left "done" alone on a line
  // under a teacher's name.
  const row = (s: (typeof subjects)[number], last: boolean, sub: string) => {
    const p = s.progress;
    const status = sheetOf(s.arm_id)?.status ?? "draft";
    return (
      <Row key={s.id} testID={`subject-${s.id}`} last={last}
        title={s.subject_name} sub={`${sub}${p ? ` · ${p.complete}/${p.students}` : ""}`}
        onPress={() => open(s.id)}
        right={
          <View style={{ alignItems: "flex-end", gap: 6, width: 92 }}>
            <Badge label={statusLabel(status)} tone={statusTone(status)} />
            {p && p.students > 0 ? <Bar value={p.complete / p.students} colour={p.complete === p.students ? colors.ok : b.primary} style={{ width: 80 }} /> : null}
          </View>
        } />
    );
  };
  // The office's list by class, in the API's order (level, then arm).
  const byArm = office ? [...subjects.reduce((m, s) => m.set(s.arm_id, [...(m.get(s.arm_id) ?? []), s]), new Map<number, typeof subjects>()).values()] : [];

  return (
    <Screen title="Scores" back={false} refreshing={mine.isRefetching} onRefresh={refresh} testID="scores" scrollRef={scroll}>
      {cal.term ? <Text style={st.sub}>{`${cal.term.name} · ${cal.session?.name}`}</Text> : null}
      {cal.isPending || (mine.isPending && !!cal.session) ? <Loading label="Loading your classes…" /> : null}
      {cal.error || mine.error ? <ErrorBox message={errText(cal.error ?? mine.error)} onRetry={refresh} /> : null}
      {!cal.isPending && !cal.session ? <Empty icon="calendar" title="No school year yet" /> : null}
      {cal.session && !cal.isPending && !cal.term ? <Empty icon="calendar" title="No terms yet" /> : null}

      {mine.data && cal.term ? (
        <>
          {office ? (
            subjects.length === 0 ? (
              <Empty icon="book" title="No subjects yet" />
            ) : byArm.map((list, i) => (
              // Room under the term line before the first class's name.
              <View key={list[0]!.arm_id} style={{ marginBottom: 14, marginTop: i === 0 ? 14 : 0 }}>
                <Text style={st.armTitle}>{`${list[0]!.level_name} ${list[0]!.arm_name}`}</Text>
                <Group>{list.map((s, i) => row(s, i === list.length - 1, s.teacher_name ?? "No teacher"))}</Group>
              </View>
            ))
          ) : (
            <>
              <SectionTitle title="Subjects I teach" right={<Text style={st.count}>{subjects.length}</Text>} />
              {subjects.length === 0 ? (
                <Empty icon="book" title="No subjects yet" />
              ) : (
                <Group>{subjects.map((s, i) => row(s, i === subjects.length - 1, `${s.level_name} ${s.arm_name}`))}</Group>
              )}
            </>
          )}

          {forms.length > 0 ? (
            <View onLayout={(e) => setFormsAt(e.nativeEvent.layout.y)} testID="form-classes">
              <SectionTitle title="My form classes" />
              {forms.map((a) => (
                <View key={a.id} style={{ marginBottom: 14 }}>
                  <Text style={st.armTitle}>{`${a.level_name} ${a.name}`}</Text>
                  <Group>
                    <Row icon="check" title="Register" sub="Take today's attendance" testID={`register-${a.id}`}
                      onPress={() => router.push({ pathname: "/school/register/[arm]", params: { arm: String(a.id), session: String(cal.session!.id), name: `${a.level_name} ${a.name}` } })} />
                    <Row icon="pencil" title="Remarks and ratings" sub="For each student's report card"
                      onPress={() => router.push({ pathname: "/school/remarks/[arm]", params: { arm: String(a.id), term: String(cal.term!.id), name: `${a.level_name} ${a.name}` } })} />
                    <Row icon="clipboard" title="Assignments" sub="Classwork, holiday work, projects" last
                      onPress={() => router.push({ pathname: "/school/arm-assignments/[arm]", params: { arm: String(a.id), session: String(cal.session!.id) } })} />
                  </Group>
                </View>
              ))}
            </View>
          ) : null}

          {/* A teacher's own classes; the office's list is every class. */}
          {!office && subjects.length > 0 ? (
            <>
              <SectionTitle title="Set work" />
              <Group>
                {[...new Map(subjects.map((s) => [s.arm_id, s])).values()].map((s, i, all) => (
                  <Row key={s.arm_id} icon="clipboard" title={`${s.level_name} ${s.arm_name}`} sub="Post an assignment" last={i === all.length - 1}
                    onPress={() => router.push({ pathname: "/school/arm-assignments/[arm]", params: {
                      arm: String(s.arm_id), session: String(cal.session!.id),
                      // The subjects taught in that class, so the work is
                      // posted for one of them (subjectParam, Assignments.tsx).
                      subjects: subjectParam(subjects.filter((x) => x.arm_id === s.arm_id).map((x) => ({ id: x.id, name: x.subject_name }))),
                    } })} />
                ))}
              </Group>
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  sub: { color: colors.muted, fontSize: 15, paddingHorizontal: gutter, marginTop: -2 },
  count: { color: colors.subtle, fontWeight: "700", fontSize: 15 },
  armTitle: { color: colors.muted, fontSize: 13, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", marginHorizontal: gutter, marginBottom: 6 },
}));
