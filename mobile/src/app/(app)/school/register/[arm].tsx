// A class's register: /school/register/<arm>?session=&name=&day=.
import { useLocalSearchParams } from "expo-router";

import { RegisterScreen } from "@/features/school/RegisterScreen";

export default function RegisterRoute() {
  const { arm, session, name, day } = useLocalSearchParams<{ arm: string; session: string; name?: string; day?: string }>();
  return <RegisterScreen armId={Number(arm)} sessionId={Number(session)} name={name ?? "Class"} initialDay={day} />;
}
