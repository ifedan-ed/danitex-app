// A school event and its photographs: /school/event/<id>.
import { useLocalSearchParams } from "expo-router";

import { EventDetail } from "@/features/school/Notices";

export default function EventRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventDetail id={Number(id)} />;
}
