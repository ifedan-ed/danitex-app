// Where theory answers are not marked (GET /prep/theory says on: false), the
// website's "coming soon" state: said plainly, with the way to what works
// instead (web/src/prep/TheoryPage.tsx, NotYet). Shared by the subjects'
// screen and a question screen reached by a link.
import { router } from "expo-router";

import { Button, Empty } from "@/components/ui";

export function TheoryNotYet() {
  return (
    <Empty icon="pencil" title="Theory practice is coming soon"
      text="Practise objective questions in the meantime."
      action={<Button kind="primary" label="Build a session" icon="play" onPress={() => router.push("/prep/start")} style={{ marginTop: 14 }} testID="theory-build" />} />
  );
}
