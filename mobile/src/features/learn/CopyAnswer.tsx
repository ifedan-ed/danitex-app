// Copy under a tutor answer: the whole answer as plain words (its maths in
// Unicode, no Markdown marks: plainText in features/shared/plainMath.ts),
// for a note or a message, where selecting a long answer paragraph by
// paragraph would be slow. What the tutor worked out under its words comes
// too, in the order it is shown (answerText): the maths result and its
// steps, and a practice question it wrote with the question's answer. A
// quiet icon, as Soloclef's answers have; a tick for a moment once copied,
// said aloud to a screen reader. Selecting part of a paragraph is the text's
// own long press (components/ReadingText.tsx).
import * as Clipboard from "expo-clipboard";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable } from "react-native";

import type { TutorPart } from "@/api/learn";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/ui";
import { copyTeX, plainText } from "@/features/shared/plainMath";
import { useColors } from "@/lib/theme";

/** How long the tick shows after a copy. */
export const COPY_TICK_MS = 1500;

/** The heading over a practice question, as TutorParts draws it. */
export const PRACTICE_LABEL = "Practice question written by the tutor · not a past paper";

/** Lines after the first indented under a number ("1. "), so a step that
 * runs to several lines stays under its number. */
const under = (text: string, pad: string) => text.replace(/\n/g, `\n${pad}`);

/** One part drawn under an answer, as plain words; "" for a part that has
 * none to copy (a drawing, a video's card, a quiz to start). */
function partText(part: TutorPart): string {
  if (part.type === "maths") {
    const lines: string[] = [];
    if (part.latex) lines.push(copyTeX(part.latex));
    (part.steps ?? []).forEach((s, i) => {
      const n = `${i + 1}. `;
      const pad = " ".repeat(n.length);
      lines.push(n + under(plainText(s.text), pad));
      if (s.latex) lines.push(pad + under(copyTeX(s.latex), pad));
    });
    return lines.filter((l) => l.trim() !== "").join("\n");
  }
  if (part.type === "practice_question" && part.written) {
    const w = part.written;
    // The answer goes too, though it is behind a tap on the screen: what is
    // copied is kept to study from later, and there is no tap in a note.
    return [
      PRACTICE_LABEL,
      plainText(w.stem),
      ...(w.options ?? []).map((o, i) => `${String.fromCharCode(65 + i)}. ${under(plainText(o), "   ")}`),
      `Answer: ${plainText(w.correct_answer)}`,
      plainText(w.explanation ?? ""),
    ].filter((l) => l.trim() !== "").join("\n");
  }
  return "";
}

/** Whether any part under an answer has words to copy. */
export function hasCopyableParts(parts: readonly TutorPart[]): boolean {
  return parts.some((p) => p.type === "maths" || (p.type === "practice_question" && !!p.written));
}

/** What Copy writes: the answer's words, then each worked part under it in
 * the order shown, kept apart by a blank line. Pure. */
export function answerText(content: string, parts: readonly TutorPart[] = []): string {
  return [plainText(content), ...parts.map(partText)].filter((x) => x.trim() !== "").join("\n\n");
}

export function CopyAnswer({ text, parts }: { text: string; parts?: readonly TutorPart[] }) {
  const colors = useColors();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // No tick left to fire on a screen that has gone.
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = () => {
    // Made at the press, not on every draw: most answers are never copied.
    Clipboard.setStringAsync(answerText(text, parts)).then(() => {
      setCopied(true);
      AccessibilityInfo.announceForAccessibility("Answer copied");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPY_TICK_MS);
    }, () => toast("Could not copy", { error: true }));
  };
  return (
    <Pressable onPress={copy} hitSlop={10} accessibilityRole="button" accessibilityLabel={copied ? "Answer copied" : "Copy answer"}
      style={({ pressed }) => [{ alignSelf: "flex-start", padding: 4, marginLeft: -4, marginTop: -4 }, pressed && { opacity: 0.5 }]} testID="tutor-copy">
      <Icon name={copied ? "check" : "copy"} size={17} color={colors.muted} />
    </Pressable>
  );
}
