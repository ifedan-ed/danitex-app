// One message of the school's mailbox: /school/mail/<id>.
import { useLocalSearchParams } from "expo-router";

import { MailRead } from "@/features/school/Mail";

export default function MailMessageRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MailRead id={Number(id)} />;
}
