// One question as the learner answers it: the stem (maths drawn natively by
// MathText), its picture, then the options as big tappable cards (A, B, C…)
// or a box for a fill-in. Once answered in practice, the options say which
// was right and which was the learner's; the explanation is RevealPanel.
// A mock shows only "Saved" until the end. Shared by the player, the review,
// the saved questions and an offline pack, so all four look the same. In an
// SAT-style module an option can be crossed out (the SAT's answer
// eliminator, web/src/prep/sat/SatPlayer.tsx): `striking` shows a cross-out
// button on each option, and a crossed-out option stays dimmed and struck.
//
// Selection (components/ReadingText.tsx): the stem and the explanation may
// be selected in part in practice, a review, a saved question and a pack;
// never in a mock or a CBT (`mock`, `changeable`), and never under the
// player's NoTextSelection while one is sat. The options are buttons and are
// never selectable.
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import type { Question, Reveal } from "@/api/prep";
import { MathText } from "@/components/MathText";
import { Icon } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { makeStyles, useColors } from "@/lib/theme";
import { shownAnswer } from "./player";
import { gridInClean, gridInMax, gridInPreview } from "./sat";
import { QuestionImage } from "./QuestionImage";
import type { About } from "@/features/learn/ask";
import { AskButton } from "@/features/learn/askControls";
import { BAR_TEXT_SCALE } from "@/lib/largeText";
import { optionMaths } from "@/lib/math/option";

const LETTERS = "ABCDEFGHIJ";

/** The options a question offers: its own, or True and False. */
export function optionsOf(q: Pick<Question, "type" | "options">): string[] {
  if (q.type === "true_false") return (q.options?.length ? q.options : ["True", "False"]);
  return q.options ?? [];
}

export function QuestionView({ question, label, given, correct, reveal, locked, onAnswer, onChoice, mock, changeable, chosenNow, waiting, busy, struck, striking, onStrike, gridIn, testID }: {
  question: Question;
  label: string;
  /** The learner's answer, once given. */
  given: string | null;
  /** Whether it was right (practice, once marked). */
  correct?: boolean | null;
  reveal?: Reveal | null;
  locked: boolean;
  onAnswer?: (value: string) => void;
  /** A mock: told what is chosen (or typed) and not yet saved, so the
   * player saves it without being asked (web/src/prep/pendingAnswer.ts).
   * typed: a fill-in, saved only when the question is left. */
  onChoice?: (value: string, typed: boolean) => void;
  /** A mock: no right or wrong shown, and an option is chosen then saved. */
  mock?: boolean;
  /** A CBT: the answer can be changed until the paper is submitted, as in
   * JAMB's; a tap saves the new choice at once. */
  changeable?: boolean;
  /** With changeable: the answer saved so far. */
  chosenNow?: string | null;
  waiting?: boolean;
  busy?: boolean;
  /** The options crossed out (an SAT-style module). */
  struck?: readonly string[];
  /** Crossing out is on: every option shows its cross-out button. */
  striking?: boolean;
  onStrike?: (option: string) => void;
  /** An SAT student-produced response (with changeable): the box is the
   * answer, saved as it is typed and cleaned to what the SAT's box takes,
   * with a preview of how it reads, as on the website's SAT player. */
  gridIn?: boolean;
  testID?: string;
}) {
  const brand = useBrand();
  const colors = useColors();
  const st = useSt();
  // A changeable paper (a CBT, an SAT module) shows the answer kept so far.
  const [typed, setTyped] = useState(changeable && chosenNow ? chosenNow : "");
  const [chosen, setChosen] = useState<string | null>(null);
  const options = optionsOf(question);
  const right = reveal?.correct_answer ?? null;

  const pick = (o: string) => {
    if (locked) return;
    tap();
    // Practice marks at once, as the website does on Check answer; a mock
    // waits for "Save" so a slip of the thumb is not the answer that counts,
    // but the player saves the choice itself after a short pause or when
    // the question is left (onChoice), so moving on never loses it.
    if (changeable) onAnswer?.(o);
    else if (mock) { setChosen(o); onChoice?.(o, false); }
    else onAnswer?.(o);
  };

  return (
    <View style={st.card} testID={testID}>
      {/* A one-question session has no number to show (Player). */}
      {label ? <Text style={st.label}>{label}</Text> : null}
      <MathText text={question.stem} style={st.stem} selectable={!mock && !changeable} />
      <QuestionImage imageKey={question.stem_image_key} size={question.stem_image_size} alt="The question's picture" />
      {question.type === "fill_blank" && gridIn && changeable ? (
        <GridIn value={chosenNow ?? ""} locked={locked} onAnswer={(v) => onAnswer?.(v)} />
      ) : question.type === "fill_blank" ? (
        <View style={{ marginTop: 12, gap: 10 }}>
          {given !== null ? (
            <View style={[st.option, correct === true ? st.right : correct === false ? st.wrong : st.mine]}>
              <Text style={st.optionText}>{given}</Text>
              {correct === true ? <Icon name="tickFill" size={22} color={colors.ok} /> : correct === false ? <Icon name="x" size={22} color={colors.danger} /> : null}
            </View>
          ) : (
            <>
              <TextInput value={typed} onChangeText={(v) => { setTyped(v); if (mock) onChoice?.(v, true); }} placeholder="Type your answer" placeholderTextColor={colors.subtle}
                autoCapitalize="none" autoCorrect={false} style={st.input} editable={!locked} accessibilityLabel="Your answer"
                onSubmitEditing={() => typed.trim() && onAnswer?.(typed.trim())} returnKeyType="done" />
              <Button kind="primary" label={mock ? "Save answer" : "Check answer"} busy={busy} disabled={!typed.trim() || locked} onPress={() => onAnswer?.(typed.trim())} />
            </>
          )}
          {correct === false && right ? <Text style={st.correctLine}>{`Answer: ${shownAnswer(right)}`}</Text> : null}
        </View>
      ) : (
        <View style={{ marginTop: 12, gap: 10 }} accessibilityRole="radiogroup">
          {options.map((o, i) => {
            const mine = given === o || (given === null && (changeable ? chosenNow === o : chosen === o));
            const isRight = right !== null && o === right;
            const out = !!struck?.includes(o);
            const tone = given === null
              ? (mine ? { borderColor: brand.primary, backgroundColor: brand.soft } : null)
              : isRight ? st.right : mine ? (mock || correct === null ? st.mine : st.wrong) : st.dim;
            return (
              <Pressable key={`${i}-${o}`} onPress={() => pick(o)} disabled={locked || given !== null || (changeable && chosenNow === o)}
                style={({ pressed }) => [st.option, tone, out && st.struck, pressed && { opacity: 0.85 }]}
                accessibilityRole="radio" accessibilityState={{ checked: mine, disabled: locked }} aria-checked={mine} testID={`option-${i}`}
                accessibilityHint={out ? "Crossed out" : undefined}>
                <View style={[st.letter, mine && { backgroundColor: brand.primary, borderColor: brand.primary }]}>
                  <Text style={[st.letterText, mine && { color: brand.onPrimary }]} maxFontSizeMultiplier={BAR_TEXT_SCALE}>{LETTERS[i] ?? "•"}</Text>
                </View>
                <View style={{ flex: 1 }}><MathText text={optionMaths(o)} style={[st.optionText, out && st.struckText]} /></View>
                {onStrike && (striking || out) ? (
                  <Pressable onPress={() => { tap(); onStrike(o); }} hitSlop={6} style={[st.strike, out && { borderColor: brand.primary }]} testID={`strike-${i}`}
                    accessibilityRole="button" accessibilityLabel={out ? `Undo crossing out ${LETTERS[i] ?? ""}` : `Cross out ${LETTERS[i] ?? ""}`}>
                    {out ? <Icon name="reset" size={16} color={brand.primary} /> : <Text style={[st.letterText, st.strikeLetter]} maxFontSizeMultiplier={BAR_TEXT_SCALE}>{LETTERS[i] ?? "•"}</Text>}
                  </Pressable>
                ) : null}
                {given !== null && isRight ? <Icon name="tickFill" size={22} color={colors.ok} /> : null}
                {given !== null && mine && !isRight && correct === false ? <Icon name="x" size={22} color={colors.danger} /> : null}
              </Pressable>
            );
          })}
          {mock && !changeable && given === null && chosen !== null ? (
            <Button kind="primary" label="Save answer" icon="check" busy={busy} onPress={() => onAnswer?.(chosen)} testID="save-answer" />
          ) : null}
        </View>
      )}
      {mock && given !== null ? (
        <View style={st.saved}><Icon name="check" size={16} color={colors.muted} /><Text style={st.savedText}>{waiting ? "Saved on this device." : "Saved."} Your first answer counts.</Text></View>
      ) : null}
    </View>
  );
}

/** The SAT's answer box: what is typed is cleaned at once (a letter or a
 * second point never shows), held to the box's length, and saved as it
 * stands; the preview draws a fraction as one. The value is the answer the
 * player holds, so Clear answer empties the box too. */
function GridIn({ value, locked, onAnswer }: { value: string; locked: boolean; onAnswer: (v: string) => void }) {
  const colors = useColors();
  const st = useSt();
  const preview = gridInPreview(value);
  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <TextInput value={value} onChangeText={(v) => { const c = gridInClean(v); if (c !== value) onAnswer(c); }} maxLength={gridInMax(value)}
        placeholder="Your answer" placeholderTextColor={colors.subtle} keyboardType="numbers-and-punctuation" autoCapitalize="none" autoCorrect={false}
        style={[st.input, st.gridIn]} editable={!locked} accessibilityLabel="Your answer" testID="grid-in" />
      {preview ? (
        <View style={st.preview} testID="grid-in-preview">
          <Text style={st.previewLabel}>Answer preview</Text>
          <MathText text={preview} style={{ fontSize: 17, color: colors.text }} />
        </View>
      ) : null}
      <Text style={st.rule}>A whole number, a decimal or a fraction such as 7/2, never a mixed number. Up to 5 characters, 6 with a minus sign.</Text>
    </View>
  );
}

/** A key point's words, without a list mark its writer may have typed
 * ("- ", "* ", "• "): the list draws its own bullet. */
export function keyPoint(k: string): string {
  return k.replace(/^\s*(?:[-*•]\s+)+/, "");
}

/** What the answer was and why: the correct answer, the explanation, why
 * each wrong option is wrong, and the key points, as the website's
 * RevealPanel says them, each selectable in part. With `about` (a bank
 * question), the tutor is offered as on the website: "Ask about this"
 * (AskTutor.tsx). */
export function RevealPanel({ reveal, correct, given, about }: { reveal: Reveal; correct: boolean | null; given: string | null; about?: About }) {
  const colors = useColors();
  const st = useSt();
  const why = reveal.option_explanations as Record<string, string> | null | undefined;
  const mineWhy = given && why ? why[given] : undefined;
  return (
    <View style={[st.reveal, correct === true ? { borderLeftColor: colors.ok } : correct === false ? { borderLeftColor: colors.danger } : null]}>
      <Text style={[st.verdict, { color: correct === true ? colors.okFg : correct === false ? colors.dangerFg : colors.text }]}>
        {correct === true ? "Right" : correct === false ? "Not quite" : "The answer"}
      </Text>
      {correct !== true ? <MathText text={`Answer: ${shownAnswer(reveal.correct_answer)}`} style={st.revealAnswer} selectable /> : null}
      {mineWhy ? <MathText text={mineWhy} style={st.revealText} selectable /> : null}
      {reveal.explanation ? <MathText text={reveal.explanation} style={st.revealText} selectable /> : null}
      <QuestionImage imageKey={reveal.explanation_image_key} size={reveal.explanation_image_size} alt="The explanation's picture" />
      {(reveal.key_points ?? []).length ? (
        <View style={{ gap: 4, marginTop: 4 }}>
          <Text style={st.kpHead}>Key points</Text>
          {(reveal.key_points ?? []).map((k, i) => (
            // The bullet is drawn here, not written into the text as "- ":
            // MathText draws plain text as it is, so a point without maths
            // showed the dash while one with maths got a bullet.
            <View key={i} style={st.kp} testID="key-point">
              <Text style={[st.revealText, st.kpDot]}>•</Text>
              <View style={{ flex: 1 }}><MathText text={keyPoint(k)} style={st.revealText} selectable /></View>
            </View>
          ))}
        </View>
      ) : null}
      {about ? <AskButton about={about} /> : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16 },
  label: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 8 },
  stem: { color: colors.text, fontSize: 17.5, lineHeight: 26 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 10 },
  optionText: { color: colors.text, fontSize: 16.5, lineHeight: 23 },
  letter: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  letterText: { color: colors.muted, fontWeight: "800", fontSize: 14 },
  right: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  wrong: { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg },
  mine: { borderColor: colors.borderStrong, backgroundColor: colors.well },
  dim: { opacity: 0.6 },
  struck: { opacity: 0.55 },
  struckText: { textDecorationLine: "line-through" },
  strike: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  strikeLetter: { textDecorationLine: "line-through" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 52, fontSize: 17, color: colors.text, backgroundColor: colors.input },
  gridIn: { fontVariant: ["tabular-nums"], letterSpacing: 1, fontSize: 19, fontWeight: "700" },
  preview: { flexDirection: "row", alignItems: "center", gap: 10 },
  previewLabel: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  rule: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  correctLine: { color: colors.okFg, fontWeight: "700", fontSize: 15 },
  saved: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  savedText: { color: colors.muted, fontSize: 14 },
  reveal: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, borderLeftWidth: 5, borderLeftColor: colors.info, padding: 16, gap: 8 },
  verdict: { fontSize: 18, fontWeight: "800" },
  revealAnswer: { color: colors.text, fontSize: 16, fontWeight: "700", lineHeight: 23 },
  revealText: { color: colors.text, fontSize: 15.5, lineHeight: 23 },
  kp: { flexDirection: "row", gap: 8 },
  kpDot: { minWidth: 16 },
  kpHead: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
}));
