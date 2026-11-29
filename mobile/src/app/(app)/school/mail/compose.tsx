// Writing from the school's mailbox: /school/mail/compose, with reply=<id>
// (and all=1 for everyone) or forward=<id>.
import { useLocalSearchParams } from "expo-router";

import { MailCompose } from "@/features/school/Mail";

export default function MailComposeRoute() {
  const { reply, all, forward } = useLocalSearchParams<{ reply?: string; all?: string; forward?: string }>();
  return <MailCompose reply={reply ? Number(reply) : undefined} all={all === "1"} forward={forward ? Number(forward) : undefined} />;
}
