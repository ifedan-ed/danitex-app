// A subject's mark sheet: /school/sheet/<class subject id>?term=<term id>.
import { useLocalSearchParams } from "expo-router";

import { SheetScreen } from "@/features/school/SheetScreen";

export default function SheetRoute() {
  const { id, term } = useLocalSearchParams<{ id: string; term: string }>();
  return <SheetScreen classSubjectId={Number(id)} termId={Number(term)} />;
}
