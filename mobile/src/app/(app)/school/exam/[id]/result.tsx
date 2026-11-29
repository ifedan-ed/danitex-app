// A student's result for one exam.
import { useLocalSearchParams } from "expo-router";

import { ExamResultScreen } from "@/features/exams/ExamResultScreen";

export default function Route() {
  return <ExamResultScreen id={Number(useLocalSearchParams<{ id: string }>().id)} />;
}
