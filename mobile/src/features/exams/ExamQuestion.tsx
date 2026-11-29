// One question of an exam, as the player draws it (the website's
// web/src/exams/ExamQuestion.tsx): the stem and its picture, then the
// options as rows with a letter, or a box to type in. Unlike Prep, an
// answer may be changed until the end (the latest stands). Typed answers
// show as they are typed and are handed on after a short pause, so the
// outbox is not written on every key.
//
// A practical with a table, graph or steps is answered on Prep's practical
// card (features/prep/PracticalCard), as on the website: its working goes
// through the same pause as typed words, as the JSON the server marks
// (qbank.PracticalAnswer). One written out in words alone, as WAEC's
// alternative to practical often is, is answered like an essay.
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Text, TextInput, View } from "react-native";

import { MathText } from "@/components/MathText";
import { Drawings } from "@/features/drawing/Drawings";
import type { LocalDrawing } from "@/features/drawing/local";
import { LIMITS, type Drawing } from "@/features/drawing/model";
import { Button, useText } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { PracticalCard } from "@/features/prep/PracticalCard";
import { QuestionImage } from "@/features/prep/QuestionImage";
import { optionsOf } from "@/features/prep/QuestionView";
import { ChoiceList } from "@/features/sitting/parts";
import { wordCount, type PaperQuestion } from "./sitting";
// The one answer limit, shared with the website and the server.
import { MAX_ANSWER, answerCountText } from "../../../../web/src/marking/limits";

const PAUSE_MS = 500;

export function ExamQuestion({ item, answer, onAnswer, disabled, handOnRef, drawings, onDrawing }: {
  item: PaperQuestion; answer: string; onAnswer: (value: string) => void; disabled: boolean;
  /** A written answer's drawings (docs/exams.md, "Drawings in answers"). */
  drawings?: readonly LocalDrawing[];
  /** A drawing saved (with its PNG) or, with null, removed. */
  onDrawing?: (key: string, drawing: Drawing | null, png: string | null) => void;
  /** Set to "hand the typed words on now". A phone's text box keeps its
   * focus when a button is pressed (it does not blur as a browser's does),
   * so the player calls this before it submits or the app is left. */
  handOnRef?: MutableRefObject<(() => void) | null>;
}) {
  const st = useSt();
  const colors = useColors();
  const tx = useText();
  const q = item.question;
  const typed = q.type === "fill_blank";
  const practical = q.type === "practical" && q.practical ? q.practical : null;
  const long = q.type === "essay" || (q.type === "practical" && !practical);
  const [words, setWords] = useState(answer);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onAnswer);
  useEffect(() => { latest.current = onAnswer; }, [onAnswer]);
  const pending = useRef<string | null>(null);

  // An answer that arrives from outside (one kept on this phone from an
  // earlier visit, read after the box was shown) replaces the box's text,
  // unless the student is typing: their words are newer.
  useEffect(() => {
    if (pending.current === null) setWords(answer);
  }, [answer]);

  // Whatever is still waiting for its pause is handed on when the question
  // is left, so moving on never loses the last words typed.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (pending.current !== null) latest.current(pending.current);
  }, []);

  // Leaving the box hands the words on at once.
  const now = () => {
    if (timer.current) clearTimeout(timer.current);
    if (pending.current !== null) {
      const v = pending.current;
      pending.current = null;
      latest.current(v);
    }
  };
  useEffect(() => {
    if (!handOnRef) return;
    handOnRef.current = now;
    return () => { handOnRef.current = null; };
  });

  const type = (v: string) => {
    setWords(v);
    pending.current = v;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      pending.current = null;
      latest.current(v);
    }, PAUSE_MS);
  };

  const meta = `Question ${item.number} · ${item.marks} mark${item.marks === 1 ? "" : "s"}`;
  if (practical) {
    return (
      <View testID={`exam-question-${item.number}`}>
        <PracticalCard keptDrawing practical={practical} stem={q.stem} imageKey={q.stem_image_key} imageSize={q.stem_image_size} label={meta} locked={disabled} submitLabel="" onAnswer={() => undefined}
          given={answer || null} onChange={type} />
      </View>
    );
  }
  const count = wordCount(words);
  return (
    <View style={st.card} testID={`exam-question-${item.number}`}>
      <Text style={st.meta}>{meta}</Text>
      <MathText text={q.stem} style={st.stem} />
      <QuestionImage imageKey={q.stem_image_key} size={q.stem_image_size} alt="The question's picture" />
      {typed || long ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          <Text style={tx.label}>Your answer</Text>
          <TextInput value={words} onChangeText={type} onBlur={now} editable={!disabled} multiline={long} maxLength={long ? MAX_ANSWER : 2000}
            autoCapitalize={long ? "sentences" : "none"} autoCorrect={long} placeholder="Type your answer" placeholderTextColor={colors.subtle}
            style={[st.input, long && st.long]} accessibilityLabel="Your answer" testID="exam-typed" />
          {long ? <Text style={[tx.small, { textAlign: "right" }]} testID="exam-count">{answerCountText(count, words)}</Text> : null}
          {item.written && onDrawing ? (
            <Drawings items={drawings ?? []} max={LIMITS.perExamAnswer} disabled={disabled} picture testIDPrefix="exam-drawing"
              onSave={(key, d, png) => onDrawing(key, d, png)} onRemove={(key) => onDrawing(key, null, null)} />
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 10, marginTop: 4 }}>
          <ChoiceList options={optionsOf(q)} value={answer} onPick={onAnswer} disabled={disabled} letters testIDPrefix="exam-option" />
          {answer ? <Button small icon="reset" label="Clear my answer" onPress={() => onAnswer("")} disabled={disabled} style={{ alignSelf: "flex-start" }} testID="exam-clear" /> : null}
        </View>
      )}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  card: { gap: 12 },
  meta: { color: colors.muted, fontSize: 12.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  stem: { color: colors.text, fontSize: 17.5, lineHeight: 26 },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 50, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  long: { minHeight: 220, textAlignVertical: "top", paddingTop: 12 },
}));
