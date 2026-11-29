// Networks to name as PAN, LAN, MAN or WAN (web/src/complabs/networks/ScopeQuiz.tsx):
// in practice each answer is marked at once, a wrong one with the reason;
// in the mastery check nothing is marked until the end.
import { Pressable, Text, View } from "react-native";

import { tap } from "@/components/ui";
import { contrast, makeStyles, useColors } from "@/lib/theme";
import { useLabText } from "../LabFrame";
import { answer, itemOf, rightIn, scopeInfo, scopeOrder, type Quiz } from "./scopes";

export function ScopeQuiz({ quiz, onChange, locked, exam, lesson }: { quiz: Quiz; onChange: (q: Quiz) => void; locked?: boolean; exam?: boolean; lesson?: readonly string[] }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  return (
    <View style={{ gap: 16 }}>
      {lesson && lesson.length > 0 ? <View style={st.lesson}>{lesson.map((p) => <Text key={p} style={t.body}>{p}</Text>)}</View> : null}
      {quiz.items.map((id, n) => {
        const item = itemOf(id);
        const said = quiz.answers[id];
        const right = rightIn(quiz, id);
        return (
          <View key={id} style={{ gap: 8 }}>
            <Text style={t.body}>{`${n + 1}. ${item.says}`}</Text>
            <View style={st.row} accessibilityRole="radiogroup" accessibilityLabel={item.says}>
              {scopeOrder.map((s) => {
                const on = said === s;
                const mark = !exam && on ? (right ? st.right : st.wrong) : on ? st.on : null;
                const markText = !exam && on ? (right ? st.rightText : st.wrongText) : on ? st.onText : null;
                return (
                  <Pressable key={s} disabled={locked} onPress={() => { tap(); onChange(answer(quiz, id, s)); }} style={[st.btn, mark]}
                    accessibilityRole="radio" accessibilityState={{ checked: on, disabled: locked }} accessibilityLabel={s} testID={`scope-${id}-${s}`}>
                    <Text style={[st.btnText, markText]}>{s}</Text>
                  </Pressable>
                );
              })}
            </View>
            {!exam && said ? (
              <Text style={[t.body, { color: right ? colors.okFg : colors.dangerFg }]}>{right ? `Right. ${scopeInfo[item.scope].says}` : `Not a ${said}. ${scopeInfo[item.scope].says}`}</Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  lesson: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.infoBg, borderWidth: 1, borderColor: colors.infoBd },
  row: { flexDirection: "row", gap: 8 },
  btn: { flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  btnText: { color: colors.text, fontWeight: "800", fontSize: 15 },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  right: { backgroundColor: colors.ok, borderColor: colors.ok },
  wrong: { backgroundColor: colors.danger, borderColor: colors.danger },
  // The words on each fill. The palette has no colour for text on `ok`:
  // white where white reads on it (light), else the dark page (dark).
  onText: { color: colors.primaryFg },
  rightText: { color: contrast(colors.ok, "#ffffff") >= 4.5 ? "#ffffff" : colors.bg },
  wrongText: { color: colors.onDanger },
}));
