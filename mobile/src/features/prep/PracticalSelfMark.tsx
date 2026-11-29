// A marked practical, as the website's PracticalReview shows it under a
// practical once it is checked (web/src/prep/PracticalReview.tsx): where its
// marking stands (selfMarkState), every part marked (PracticalMarks), the
// model answer, and the rubric for the learner to mark herself (SelfMarks).
// One component for the player (right after "Check my practical", as the
// website's practice does), the review and the result, so the three can
// never disagree about how a practical's marks read.
//
// onSelfMark sends the marks and keeps whatever the caller holds up to date
// (the player applies the answer the API returns; the review refreshes its
// session). Left out, the rubric is shown without Save: a question the
// learner never answered has nothing to mark.
import { Text, View } from "react-native";

import type { Practical, PracticalReveal } from "@/api/prep";
import { MathText } from "@/components/MathText";
import { ConstructionDrawing } from "@/features/labs/bench/ConstructionBench";
import { makeStyles, useColors } from "@/lib/theme";
import { PracticalMarks } from "./PracticalMarks";
import { selfMarkState, workingFrom } from "./practical";
import { SelfMarks } from "./SelfMarks";

export function PracticalSelfMark({ task, reveal, answer, onSelfMark, testID = "practical-self-mark" }: {
  /** The practical as asked (the question's `practical`). */
  task: Practical | null | undefined;
  /** Its marking (the reveal's `practical`). */
  reveal: PracticalReveal;
  /** The learner's answer, as sent. */
  answer: string | null | undefined;
  onSelfMark?: (marks: number[]) => Promise<void>;
  testID?: string;
}) {
  const colors = useColors();
  const st = useSt();
  const m = selfMarkState(reveal);
  const rubric = reveal.practical.rubric ?? [];
  // A construction practical: the drawing kept with the answer, shown
  // above the marking guide, whose marks are for its arcs.
  const sheet = task?.lab?.kind === "construction" ? task.lab.construction : undefined;
  const drawing = sheet && task ? workingFrom(task, answer).figure : null;
  return (
    <View style={[st.box, { borderColor: m.pending ? colors.line : m.right ? colors.okBd : colors.dangerBd }]} testID={testID}>
      <Text style={[st.head, !m.pending && { color: m.right ? colors.okFg : colors.dangerFg }]}>{m.headline}</Text>
      {m.line ? <Text style={st.line}>{m.line}</Text> : null}
      {task ? <PracticalMarks task={task} reveal={reveal} answer={answer} /> : null}
      {sheet && drawing ? (
        <View style={{ gap: 6 }}>
          <Text style={st.label}>Your construction</Text>
          <ConstructionDrawing lab={sheet} figure={drawing} label="Your construction" />
        </View>
      ) : null}
      {reveal.practical.model_answer ? (
        <View style={{ gap: 4 }}>
          <Text style={st.label}>The model answer</Text>
          <MathText text={reveal.practical.model_answer} style={{ fontSize: 15.5, lineHeight: 22, color: colors.text }} />
        </View>
      ) : null}
      {rubric.length ? <SelfMarks rubric={rubric} given={reveal.self_marks} onSave={answer ? onSelfMark : undefined} /> : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  box: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10 },
  head: { color: colors.text, fontSize: 18, fontWeight: "800" },
  line: { color: colors.muted, fontSize: 14.5, lineHeight: 20 },
  label: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
}));
