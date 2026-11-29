// The SQL and spreadsheet practicals (web: complabs/ComputerPracticalsPage):
// the practical suite's computing subjects alone. The computer labs used to
// open the whole suite, where these sat among the bench experiments of
// every science subject. A fixed route ranks above [lab], so no lab may be
// called "practicals".
import { Screen } from "@/components/Screen";
import { computingSubjects } from "@/features/labs/computer/catalogue";
import { PracticalSubjects, usePracticalSuite } from "@/features/prep/PracticalSubjects";

export default function ComputerPracticals() {
  const q = usePracticalSuite();
  return (
    <Screen title="SQL and spreadsheet practicals" testID="computer-practicals" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <PracticalSubjects q={q} only={computingSubjects} />
    </Screen>
  );
}
