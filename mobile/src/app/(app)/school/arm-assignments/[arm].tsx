// A class's assignments for its teacher: /school/arm-assignments/<arm>?session=&subjects=
// (subjects: the teacher's subjects there, from Set work; assignmentSubjects.ts).
import { useLocalSearchParams } from "expo-router";

import { ArmAssignments } from "@/features/school/Assignments";
import { subjectsFrom } from "@/features/school/assignmentSubjects";

export default function ArmAssignmentsRoute() {
  const { arm, session, subjects } = useLocalSearchParams<{ arm: string; session: string; subjects?: string }>();
  return <ArmAssignments armId={Number(arm)} sessionId={Number(session)} subjects={subjectsFrom(subjects)} />;
}
