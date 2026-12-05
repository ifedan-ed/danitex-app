// The text screen of the test builds only (EXPO_PUBLIC_E2E=1; behind that
// guard in app/_layout.tsx, as e2e-signin is, and unreachable in a store
// build): reading text drawn by danitex's native text view
// (modules/rich-text), for the walkthrough that checks it on Expo's iPhone
// simulator and Android emulator (.maestro/rich-text.yaml). No sign-in and
// no network: the lesson is a copy (src/e2e/trigLesson.ts).
//
// - a paragraph with formulas, and one that is a link (with a formula in
//   it), which says here when it is opened (the walkthrough taps it);
// - a box to paste into, so the walkthrough can read what Copy put on the
//   phone's clipboard;
// - the opening of a real maths lesson in the lesson reader (ReadingView);
// - the whole lesson, drawn on a tap and timed from the tap until its
//   paragraphs have their heights (no layout for half a second), the time
//   shown on the screen for the walkthrough's screenshot.
// - chat bubbles as the tutor chat and a school's messages draw them (their
//   own components, TutorChat's Bubble and Messages' MessageBubble): a
//   bubble takes its words' width (the module's fitContent), and the
//   walkthrough's screenshot shows that each one holds its words, a
//   formula, a heading and a code block included.
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Redirect } from "expo-router";

import type { TutorMessage } from "@/api/learn";
import { ReadingParagraph } from "@/components/ReadingText";
import { TRIG_LESSON } from "@/e2e/trigLesson";
import { ReadingView } from "@/features/learn/ReadingView";
import { Bubble as TutorBubble } from "@/features/learn/TutorChat";
import { MessageBubble, type ThreadMessage } from "@/features/school/Messages";
import { formulaRun } from "@/lib/math/formulaRun";
import { makeStyles, useColors } from "@/lib/theme";

import type { RichRun } from "../../modules/rich-text";

const E2E = process.env.EXPO_PUBLIC_E2E === "1";

/** A tutor exchange: a question with formulas, an answer with a heading,
 * formulas and a code block, and a short reply (the narrowest bubble). */
const TUTOR: TutorMessage[] = [
  { id: 1, role: "user", content: "How do I find the gradient of the line through $(1, 2)$ and $(3, 8)$?", created_at: "2026-12-05T09:00:00Z", parts: null },
  { id: 2, role: "assistant", created_at: "2026-12-05T09:00:05Z", parts: null,
    content: "## The gradient\n\nDivide the change in $y$ by the change in $x$: $m = \\frac{y_2 - y_1}{x_2 - x_1}$.\n\n```\nm = (8 - 2) / (3 - 1) = 3\n```\n\nSo the gradient is **3**." },
  { id: 3, role: "user", content: "Thanks!", created_at: "2026-12-05T09:01:00Z", parts: null },
];

/** A school's messages: one from the school, one reply. */
const THREAD: ThreadMessage[] = [
  { id: 1, body: "Good morning. The **PTA meeting** is on Friday at 2 pm in the main hall.", from_school: true, mine: false, read_at: null, sender: "Form teacher", sent_at: "2026-12-05T08:00:00Z" },
  { id: 2, body: "Thank you, I will be there.", from_school: false, mine: true, read_at: null, sender: "Parent", sent_at: "2026-12-05T08:05:00Z" },
];

/** The lesson's opening: everything before its table of values. */
const OPENING = TRIG_LESSON.slice(0, TRIG_LESSON.indexOf("## Tables of values"));

export default function E2ERichText() {
  const st = useSt();
  const c = useColors();
  const [opened, setOpened] = useState("");
  const [pasted, setPasted] = useState("");
  const [whole, setWhole] = useState(false);
  const [took, setTook] = useState("");
  const started = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runs = useMemo<RichRun[]>(() => {
    const code = { color: c.text, backgroundColor: c.well };
    return [
      { text: "The area of a square of side " }, formulaRun("x", 17, code), { text: " is " }, formulaRun("x^2", 17, code),
      { text: ", and speed is " }, formulaRun("v = \\frac{d}{t}", 17, code), { text: "." },
    ];
  }, [c.text, c.well]);
  // A paragraph that is all link, formula included, so a tap at its middle
  // is a tap on the link.
  const link = useMemo<RichRun[]>(() => [
    { text: "Open the formula sheet for ", link: "sheet", color: "#1a73e8", underline: true },
    { ...(formulaRun("x^2", 17, { color: c.text }) as RichRun), link: "sheet", color: "#1a73e8" } as RichRun,
  ], [c.text]);
  if (!E2E) return <Redirect href="/" />;
  // Each layout of the whole lesson pushes the end back; half a second
  // without one is the lesson settled.
  const laidOut = () => {
    if (settle.current) clearTimeout(settle.current);
    const at = performance.now();
    settle.current = setTimeout(() => setTook(`Whole lesson drawn in ${Math.round(at - started.current)} ms`), 500);
  };
  return (
    <ScrollView contentContainerStyle={st.page} testID="rt-screen">
      <Text style={st.title}>Rich text</Text>
      <ReadingParagraph runs={runs} style={st.text} selectable onLink={(id) => setOpened(`Opened link: ${id}`)} testID="rt-sample" />
      <ReadingParagraph runs={link} style={st.text} selectable onLink={(id) => setOpened(`Opened link: ${id}`)} testID="rt-link" />
      <Text style={st.note} testID="rt-opened">{opened || "No link opened"}</Text>
      <TextInput value={pasted} onChangeText={setPasted} placeholder="Paste here" placeholderTextColor={c.subtle} multiline
        style={st.input} testID="rt-paste" />
      <View testID="rt-bubbles" style={st.bubbles}>
        <Text style={st.title}>Chat bubbles</Text>
        {TUTOR.map((m) => <TutorBubble key={m.id} m={m} />)}
        {THREAD.map((m) => <MessageBubble key={m.id} m={m} />)}
      </View>
      <Text style={st.title}>A lesson</Text>
      <View testID="rt-lesson"><ReadingView body={OPENING} /></View>
      <Pressable onPress={() => { started.current = performance.now(); setTook(""); setWhole(true); }} style={st.button} testID="rt-whole">
        <Text style={st.buttonText}>Draw the whole lesson</Text>
      </Pressable>
      <Text style={st.note} testID="rt-took">{took || (whole ? "Drawing…" : "")}</Text>
      {whole ? <View onLayout={laidOut}><ReadingView body={TRIG_LESSON} /></View> : null}
    </ScrollView>
  );
}

const useSt = makeStyles((colors) => ({
  page: { padding: 16, gap: 12, backgroundColor: colors.bg, paddingTop: 60 },
  title: { fontSize: 20, fontWeight: "700", color: colors.text },
  text: { fontSize: 17, lineHeight: 26, color: colors.text },
  note: { fontSize: 14, color: colors.muted },
  bubbles: { gap: 12 },
  input: { minHeight: 80, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 16, color: colors.text },
  button: { backgroundColor: colors.text, borderRadius: 8, padding: 12, alignItems: "center" },
  buttonText: { color: colors.bg, fontSize: 16, fontWeight: "600" },
}));
