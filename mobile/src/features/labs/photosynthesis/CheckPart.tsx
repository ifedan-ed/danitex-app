// Stop 8, the mastery check: eight WAEC-style objective questions dealt
// from the bank, one at a time and unaided; nothing is marked until the
// end. Mastery is all eight right in one go. Every question is shown
// afterwards with its answer and the reason. A check is dealt from the
// clock when it is opened (a test hands in its own clock), and each new
// attempt from the next seed. A native port of
// web/src/photosynthesis/CheckPart.tsx (keep the two in step), recording
// the attempt as the website does (a check outcome, passed when mastered).
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Badge } from "@/components/ui";
import { photosynthesisProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import { Act } from "./kit";
import { deal, letter, mark, perCheck } from "./questions";

export function CheckPart({ now = () => Date.now() }: { now?: () => number }) {
  const st = useSt();
  const colors = useColors();
  const { progress, record } = photosynthesisProgress.use();
  const [seed, setSeed] = useState(now);
  const questions = useMemo(() => deal(seed), [seed]);
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState<(number | null)[]>(() => Array(perCheck).fill(null));
  const [finished, setFinished] = useState(false);
  const result = mark(questions, chosen);
  const q = questions[at]!;

  const finish = () => { setFinished(true); record("check", { kind: "check", passed: result.mastered }); };
  const again = () => { setSeed((s) => s + 1); setAt(0); setChosen(Array(perCheck).fill(null)); setFinished(false); };

  if (finished) {
    return (
      <View style={{ gap: 12 }}>
        <View style={[st.score, result.mastered && st.scoreMastered]} accessibilityLiveRegion="polite" testID="check-score">
          <Text style={st.scoreN}>{result.right}<Text style={st.scoreOf}>{`/${result.total}`}</Text></Text>
          <View style={{ flex: 1, gap: 6 }}>
            <Badge tone={result.mastered ? "ok" : "warn"} label={result.mastered ? "Mastered" : "Not yet"} style={{ alignSelf: "flex-start" }} />
            <Text style={st.scoreText}>{result.mastered ? "All eight right. You have mastered the journey of energy." : "Mastery is all eight right in one go. Read each answer below, then try another check: it deals other questions."}</Text>
          </View>
        </View>
        <Act kind={result.mastered ? "quiet" : "primary"} icon="reset" label="Try another check" onPress={again} testID="check-again" />
        {questions.map((x, i) => {
          const ok = chosen[i] === x.answer;
          return (
            <View key={x.id} style={[st.review, ok ? st.reviewRight : st.reviewWrong]}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Icon name={ok ? "check" : "x"} size={18} color={ok ? colors.okFg : colors.dangerFg} />
                <Text style={st.reviewStem}>{`${i + 1}. ${x.stem}`}</Text>
              </View>
              <Text style={st.reviewAnswer}>
                {ok ? `Your answer, ${letter(x.answer)}: ${x.options[x.answer]}`
                  : `${chosen[i] === null ? "Not answered." : `You chose ${letter(chosen[i]!)}: ${x.options[chosen[i]!]}.`} The answer is ${letter(x.answer)}: ${x.options[x.answer]}.`}
              </Text>
              <Text style={st.why}>{x.why}</Text>
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={st.head}>
        <Text style={st.micro}>{`QUESTION ${at + 1} OF ${perCheck}`}</Text>
        {progress.check?.mastered ? <Badge tone="ok" label="Mastered before" /> : null}
      </View>
      <View style={st.strip}>
        {questions.map((x, i) => <View key={x.id} style={[st.pip, chosen[i] !== null && st.pipAnswered, i === at && st.pipHere]} />)}
      </View>
      <View style={st.card}>
        <Text style={st.stem}>{q.stem}</Text>
        {q.options.map((o, i) => {
          const on = chosen[at] === i;
          return (
            <Pressable key={o} onPress={() => setChosen((c) => c.map((v, j) => (j === at ? i : v)))} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={[st.option, on && st.optionOn]} testID={`option-${i}`}>
              <View style={[st.letter, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                <Text style={[st.letterText, on && { color: colors.primaryFg }]}>{letter(i)}</Text>
              </View>
              <Text style={st.optionText}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Act label="Back" onPress={() => setAt(at - 1)} disabled={at === 0} /></View>
        <View style={{ flex: 1.4 }}>
          {at < perCheck - 1
            ? <Act kind="primary" icon="play" label="Next question" onPress={() => setAt(at + 1)} disabled={chosen[at] === null} testID="check-next" />
            : <Act kind="primary" icon="check" label="Finish and mark" onPress={finish} disabled={chosen.some((c) => c === null)} testID="check-finish" />}
        </View>
      </View>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  micro: { color: colors.subtle, fontSize: 12.5, fontWeight: "800", letterSpacing: 0.6 },
  strip: { flexDirection: "row", gap: 6 },
  pip: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.well },
  pipAnswered: { backgroundColor: colors.primaryLine },
  pipHere: { backgroundColor: colors.primary },
  card: { gap: 10, padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  stem: { color: colors.text, fontSize: 17, lineHeight: 25, fontWeight: "600", marginBottom: 4 },
  option: { flexDirection: "row", gap: 12, alignItems: "center", padding: 12, minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  letter: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  letterText: { color: colors.text, fontWeight: "800" },
  optionText: { flex: 1, color: colors.text, fontSize: 15.5, lineHeight: 21 },
  score: { flexDirection: "row", gap: 14, alignItems: "center", padding: 16, borderRadius: 16, backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnBd },
  scoreMastered: { backgroundColor: colors.okBg, borderColor: colors.okBd },
  scoreN: { color: colors.text, fontSize: 40, fontWeight: "800" },
  scoreOf: { fontSize: 20, color: colors.muted },
  scoreText: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
  review: { gap: 6, padding: 14, borderRadius: 14, borderWidth: 1, backgroundColor: colors.card },
  reviewRight: { borderColor: colors.okBd },
  reviewWrong: { borderColor: colors.dangerBd },
  reviewStem: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: "700" },
  reviewAnswer: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
  why: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));
