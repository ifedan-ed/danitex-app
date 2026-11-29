// Remarks and ratings for a class: /school/remarks/<arm>?term=&name=.
import { useLocalSearchParams } from "expo-router";

import { RemarksScreen } from "@/features/school/RemarksScreen";

export default function RemarksRoute() {
  const { arm, term, name } = useLocalSearchParams<{ arm: string; term: string; name?: string }>();
  return <RemarksScreen armId={Number(arm)} termId={Number(term)} name={name ?? "Class"} />;
}
