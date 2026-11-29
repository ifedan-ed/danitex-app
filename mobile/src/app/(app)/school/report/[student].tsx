// A report card: /school/report/<student>?term=&name=.
import { useLocalSearchParams } from "expo-router";

import { ReportCard } from "@/features/school/Results";

export default function ReportRoute() {
  const { student, term, name } = useLocalSearchParams<{ student: string; term: string; name?: string }>();
  return <ReportCard studentId={Number(student)} termId={Number(term)} name={name ?? ""} />;
}
