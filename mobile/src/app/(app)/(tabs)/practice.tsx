// The Practice tab: every way to practise, in the order a learner reaches
// for it (the website's Prep tiles): build a session or browse subjects
// (topics, exams and years, each into the builder), JAMB CBT, mock exams,
// practicals, theory, question packs to take offline, then saved questions
// and history. Each row says in a line what it is. Theory is listed only
// where answers are marked, as on the website's Prep home.
import { router } from "expo-router";
import { Text, View } from "react-native";

import { Screen } from "@/components/Screen";
import { Button, Group, Row, SectionTitle, useText } from "@/components/ui";
import { useTheoryOn } from "@/features/prep/hooks";
import { gutter } from "@/lib/theme";

export default function Practice() {
  const text = useText();
  const go = (to: string) => () => router.push(to as never);
  const theory = useTheoryOn();
  return (
    <Screen title="Practice" back={false} testID="practice-tab">
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        <Text style={text.muted}>Past questions, marked as you go, or sat as a timed paper.</Text>
        <Button kind="primary" label="Build a session" icon="play" onPress={go("/prep/start")} testID="build" />
        <Button label="Browse subjects" icon="compass" onPress={go("/prep/browse")} testID="browse" />
      </View>
      <SectionTitle title="Exams" />
      <Group>
        <Row icon="calc" title="JAMB CBT" sub="Use of English and three subjects, one clock, scored out of 400" onPress={go("/prep/cbt")} />
        <Row icon="timer" title="Mock exams" sub="Papers shaped like the real ones, timed" onPress={go("/prep/mocks")} />
        <Row icon="award" title="SAT practice" sub="SAT-style tests in two modules, with estimated bands" onPress={go("/prep/sat")} />
        <Row icon="flask" title="Practicals" sub="Experiments walked through, as in WAEC and NECO" onPress={go("/prep/practicals")} last={!theory} />
        {theory ? <Row icon="pencil" title="Theory" sub="Write the answer, see the points you made" onPress={go("/prep/theory")} last /> : null}
      </Group>
      <SectionTitle title="Yours" />
      <Group>
        <Row icon="pack" title="Question packs" sub="Download a set and practise with no signal" onPress={go("/prep/packs")} />
        <Row icon="bookmark" title="Saved questions" sub="The questions you kept, with their answers" onPress={go("/prep/saved")} />
        <Row icon="history" title="History" sub="Every session, its score, and the review" onPress={go("/prep/history")} last />
      </Group>
    </Screen>
  );
}
