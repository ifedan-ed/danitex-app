// Marking a practical yourself (web/src/prep/PracticalReview.tsx, SelfMarks):
// Prep has no marker, so the parts danitex cannot check (a written answer,
// the precautions) are marked by the learner against the rubric after seeing
// the model answer. Each criterion is a row of chips, 0 up to its marks in
// halves; Save sends them (PUT .../self-marks) and the score and whether it
// counts as right follow from the server. Marking again replaces the marks.
import { useState } from "react";
import { Text, View } from "react-native";

import { Chip, Button, Note, useText } from "@/components/ui";
import { MathText } from "@/components/MathText";
import { useColors } from "@/lib/theme";
import { halves, marksText } from "./practical";

export function SelfMarks({ rubric, given, onSave }: {
  rubric: { criterion: string; marks: number }[];
  given: number[] | null | undefined;
  onSave?: (marks: number[]) => Promise<void>;
}) {
  const colors = useColors();
  const text = useText();
  const [values, setValues] = useState<number[]>(() => rubric.map((_, i) => given?.[i] ?? 0));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">(given ? "saved" : "idle");
  const [message, setMessage] = useState<string | null>(null);
  const save = async () => {
    if (!onSave) return;
    setState("saving");
    try {
      await onSave(values);
      setState("saved");
      setMessage(null);
    } catch (e) {
      setState("failed");
      setMessage((e as Error).message || "Your marks could not be saved.");
    }
  };
  return (
    <View style={{ gap: 12 }} testID="self-marks">
      <Text style={text.h2}>Mark yourself with the marking guide</Text>
      {rubric.map((c, i) => (
        <View key={i} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>{`${i + 1}.`}</Text>
            <View style={{ flex: 1 }}>
              <MathText text={c.criterion} style={{ fontSize: 15.5, lineHeight: 22, color: colors.text }} />
              <Text style={text.small}>{`${c.marks} mark${c.marks === 1 ? "" : "s"}`}</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {halves(c.marks).map((h) => (
              <Chip key={h} label={marksText(h)} on={values[i] === h} testID={`self-mark-${i}-${h}`}
                onPress={() => { if (!onSave) return; setValues(values.map((v, j) => (j === i ? h : v))); setState("idle"); }} />
            ))}
          </View>
        </View>
      ))}
      {onSave ? (
        <Button kind={state === "saved" ? "outline" : "primary"} icon={state === "saved" ? "check" : undefined} busy={state === "saving"}
          label={state === "saving" ? "Saving…" : state === "saved" ? "Marks saved" : "Save my marks"} onPress={save} testID="self-marks-save" />
      ) : null}
      {state === "saved" ? <Text style={text.small}>Change a mark and save again at any time; the new marks replace these.</Text> : null}
      {message ? <Note tone="warn" text={message} /> : null}
    </View>
  );
}
