// The practical suite (GET /prep/practicals): the science subjects with
// practicals, and how many each has. A subject opens its topics.
import { Text, View } from "react-native";

import { Screen } from "@/components/Screen";
import { useText } from "@/components/ui";
import { PracticalSubjects, usePracticalSuite } from "@/features/prep/PracticalSubjects";
import { gutter } from "@/lib/theme";

export default function Practicals() {
  const text = useText();
  const q = usePracticalSuite();
  return (
    <Screen title="Practicals" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <View style={{ paddingHorizontal: gutter, marginBottom: 14 }}>
        <Text style={text.muted}>Experiments as in the WAEC and NECO practical papers: the table, the graph, the working and the precautions, checked as you go.</Text>
      </View>
      <PracticalSubjects q={q} />
    </Screen>
  );
}
