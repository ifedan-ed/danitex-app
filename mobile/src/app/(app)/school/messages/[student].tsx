// One student's thread: /school/messages/<student>?name=.
import { useLocalSearchParams } from "expo-router";

import { MessageThread } from "@/features/school/Messages";

export default function ThreadRoute() {
  const { student, name } = useLocalSearchParams<{ student: string; name?: string }>();
  return <MessageThread studentId={Number(student)} name={name ?? "Messages"} />;
}
