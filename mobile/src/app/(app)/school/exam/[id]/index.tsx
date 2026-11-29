// Sitting one of a student's exams.
import { useLocalSearchParams } from "expo-router";

import { SitExam } from "@/features/exams/SitExam";

export default function Route() {
  return <SitExam id={Number(useLocalSearchParams<{ id: string }>().id)} />;
}
