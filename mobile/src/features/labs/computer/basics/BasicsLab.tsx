// Computer basics on the phone (web/src/complabs/basics/BasicsLab.tsx):
// the mouse and the desktop, the keyboard, touch typing, practice, and the
// mastery check, with the website's tasks, questions, passages and marks.
//
// A phone has no mouse and no key travel, and the lab says so where it
// matters instead of pretending: the desktop is worked with the finger's
// own four moves and names the mouse's each time (Desktop.tsx); the keys
// are found and struck on a drawn keyboard; and typing is on whatever
// keyboard is in hand, the phone's own or a Bluetooth one, against the
// same clock and the same mark as at a computer.
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Text, TextInput, View } from "react-native";

import { Button, Chip, Segmented } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { Callout, CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import { deskCheck, deskPractice, deskTasks, type Desk } from "./desk";
import { Desktop } from "./Desktop";
import { FingerGuide, useGuideSeen } from "./FingerGuide";
import { Keyboard } from "./Keyboard";
import {
  comboOf, comboSays, groupDoes, groupName, isMod, keyDoes, keyRight, keyRound, lineCheck, lineTasks, shortcutRight, strike,
  type AnyQuestion, type Group, type Key, type Line, type Mod,
} from "./keys";
import { ACCURACY_NEEDED, WPM_NEEDED, drills, fastEnough, fingerOf, homeKeys, passages, score, typedTo, typingOf, type Score, type Typing } from "./typing";

type Tab = "mouse" | "keyboard" | "typing" | "practise" | "check";
const tabs = [
  { value: "mouse", label: "Mouse and desktop" }, { value: "keyboard", label: "Keyboard" }, { value: "typing", label: "Typing" },
  { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" },
] as const;

const deskBench: Bench<Desk> = (desk, change, locked) => <Desktop desk={desk} onChange={change} locked={locked} />;
const lineBench: Bench<Line> = (line, change, locked) => <LineEditor line={line} onChange={change} locked={locked} />;

export function BasicsLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("mouse");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "mouse" && (
        <TaskSequence lab="basics" tasks={deskTasks} showHow bench={deskBench}
          after="Those are the moves of the mouse, the windows and a proper shut down. Go on to the keyboard." />
      )}
      {tab === "keyboard" && <KeyboardTab />}
      {tab === "typing" && <TypingTab />}
      {tab === "practise" && <Practise seed={start} />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

// One line of text with a cursor, worked by the drawn keyboard. The
// phone's own keyboard is not used here: it has no Delete, no arrows and
// no Caps Lock, which are the keys this teaches.
function LineEditor({ line, onChange, locked }: { line: Line; onChange: (l: Line) => void; locked: boolean }) {
  const st = useSt();
  const t = useLabText();
  return (
    <View style={{ gap: 8 }}>
      <View style={st.line} accessibilityLabel={`The line: ${line.text === "" ? "empty" : line.text}`} testID="line">
        <Text style={st.lineText}>{line.text.slice(0, line.caret)}</Text><View style={st.caret} /><Text style={st.lineText}>{line.text.slice(line.caret)}</Text>
      </View>
      <Text style={t.muted}>{line.caps ? "Caps Lock is on. " : ""}{line.shift ? "Shift is held for the next key. " : ""}Tap the keys below. Slide the keyboard sideways for Backspace, Delete and the arrows.</Text>
      <Keyboard caps={line.caps} lit={(k) => (k.name === "Shift" && line.shift) || (k.name === "Caps Lock" && line.caps)} onKey={locked ? undefined : (k) => onChange(strike(line, k.id))} />
    </View>
  );
}

// What a key does, in a sentence.
function keySays(key: Key): string {
  const does = keyDoes[key.name]
    ?? (key.group === "function" ? groupDoes.function : key.group === "numeric" ? groupDoes.numeric : key.group === "cursor" ? "Moves the cursor one place that way."
      : key.shift && key.shift !== key.label ? `Types ${key.char}; with Shift, ${key.shift}.` : `Types the letter ${key.label}; with Shift, the capital.`);
  return `${key.name} (${groupName[key.group].toLowerCase()}). ${does}`;
}

// The keyboard's groups and special keys to look over, then the line tasks.
function KeyboardTab() {
  const st = useSt();
  const t = useLabText();
  const [group, setGroup] = useState<Group>("alphanumeric");
  const [key, setKey] = useState<Key | null>(null);
  return (
    <>
      <Panel title="The parts of the keyboard">
        <View style={st.chips} accessibilityLabel="Group of keys">
          {(Object.keys(groupName) as Group[]).map((g) => <Chip key={g} label={groupName[g]} on={group === g && !key} onPress={() => { setGroup(g); setKey(null); }} testID={`group-${g}`} />)}
        </View>
        <Keyboard lit={(k) => (key ? k.id === key.id : k.group === group)} onKey={(k) => { setKey(k); setGroup(k.group); }} />
        <Text style={t.body} accessibilityLiveRegion="polite" testID="key-says">
          {key ? keySays(key) : `${groupName[group]}. ${groupDoes[group]} Tap any key to see what it does; slide the keyboard sideways to see all of it.`}
        </Text>
      </Panel>
      <TaskSequence lab="basics" tasks={lineTasks} showHow bench={lineBench} after="Go on to Typing, or to Practise for the shortcuts." />
    </>
  );
}

// ------------------------------------------------------------------ typing

// The time now, twice a second while the clock is running, for the live speed.
function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);
  // While the clock is stopped the time is not read: a score then is of a typing not begun, or of one that has its own end.
  return now;
}

/** A passage to type. The box that takes the typing lies over the passage
 * and shows nothing of its own, so a tap on the passage brings up the
 * phone's keyboard (a Bluetooth keyboard types into it the same way), and
 * what is typed is shown on the passage itself, right or wrong, character
 * by character. Corrections and capitals by the phone are switched off:
 * the fingers are being marked, not the phone's guesses. */
export function TypingBox({ text, hints, onDone }: { text: string; hints?: boolean; onDone: (s: Score) => void }) {
  const st = useSt();
  const t = useLabText();
  const [typing, setTyping] = useState<Typing>(() => typingOf(text));
  // The typing as of the last key, kept apart from what is drawn: a fast
  // typist's next key can arrive before the screen has been drawn again,
  // and it must be counted against the latest text, not the drawn one.
  const latest = useRef(typing);
  const now = useNow(typing.started !== null && typing.ended === null);
  const s = score(typing, now);
  const next = typing.target[typing.typed.length];
  const finger = next === undefined ? undefined : fingerOf(next);
  return (
    <View style={{ gap: 10 }}>
      <View style={st.stats} accessibilityLabel="Your typing">
        <Figure value={String(s.wpm)} unit="words a minute" label="Speed" />
        <Figure value={`${s.accuracy}%`} unit="" label="Accuracy" />
        <Figure value={`${s.seconds} s`} unit="" label="Time" />
      </View>
      <View style={st.passage}>
        <Text style={st.passageText} accessibilityLabel={`The passage: ${typing.target}`} testID="typing-passage">
          {[...typing.target].map((c, i) => (
            <Text key={i} style={i < typing.typed.length ? (typing.typed[i] === c ? st.right : st.wrong) : i === typing.typed.length ? st.next : undefined}>{c}</Text>
          ))}
        </Text>
        <TextInput value={typing.typed} editable={typing.ended === null} multiline autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off"
          contextMenuHidden caretHidden smartInsertDelete={false} style={st.over} accessibilityLabel="Type the passage here" testID="typing-input"
          onChangeText={(value) => {
            const before = latest.current;
            const after = typedTo(before, value, Date.now());
            latest.current = after;
            setTyping(after);
            if (after.ended !== null && before.ended === null) onDone(score(after, after.ended));
          }} />
      </View>
      {typing.ended === null ? (
        <Text style={t.muted} accessibilityLiveRegion="polite" testID="typing-says">
          {typing.started === null ? "Tap the passage and start typing. The clock starts at your first key. " : ""}
          {hints && next !== undefined && finger ? `Next: ${next === " " ? "space" : next}. At a real keyboard, with the ${finger}${finger === "thumb" ? "" : " finger"}${/[A-Z]/.test(next) ? ", holding Shift with the other hand" : ""}.` : ""}
        </Text>
      ) : null}
    </View>
  );
}

function Figure({ value, unit, label }: { value: string; unit: string; label: string }) {
  const st = useSt();
  return (
    <View style={st.figure}>
      <Text style={st.figureLabel}>{label}</Text>
      <Text style={st.figureValue}>{value}</Text>
      {unit ? <Text style={st.figureUnit}>{unit}</Text> : null}
    </View>
  );
}

// Typing: the finger guide the first time, then the drills. A learner who
// has gone on to the drills once starts there, with the guide a button away.
function TypingTab() {
  const [seen, markSeen] = useGuideSeen();
  // What the learner picked here; until then, the guide unless it was seen.
  const [picked, setGuide] = useState<boolean | null>(null);
  // Nothing is drawn until the phone's storage has said whether the guide
  // was seen: the drills must not flash before the guide, nor the guide before the drills.
  if (picked === null && seen === undefined) return null;
  const guide = picked ?? !seen;
  return guide ? <FingerGuide onStart={() => { setGuide(false); markSeen(); }} /> : <Drills onGuide={() => setGuide(true)} />;
}

function Drills({ onGuide }: { onGuide: () => void }) {
  const st = useSt();
  const t = useLabText();
  const { record } = computerProgress.use();
  const [at, setAt] = useState(0);
  const [turn, setTurn] = useState(0);
  const [done, setDone] = useState<Score | null>(null);
  const drill = drills[at] as (typeof drills)[number];
  const go = (i: number) => { setAt(i); setDone(null); setTurn((n) => n + 1); };
  return (
    <Panel title={`Touch typing: ${drill.name.toLowerCase()}`}>
      <View style={st.chips} accessibilityLabel="Drill">
        {drills.map((d, i) => <Chip key={d.id} label={d.name} on={i === at} onPress={() => go(i)} testID={`drill-${d.id}`} />)}
      </View>
      <Text style={t.muted}>{drill.note}</Text>
      <TypingBox key={`${drill.id}-${turn}`} text={drill.text} hints onDone={(s) => { setDone(s); record("basics", { kind: "practice" }); }} />
      {done ? (
        <>
          <Callout tone={fastEnough(done) ? "success" : "info"} title={`${done.wpm} words a minute at ${done.accuracy}% accuracy.`}>
            {fastEnough(done) ? `That is past the mark for the mastery check: ${WPM_NEEDED} words a minute at ${ACCURACY_NEEDED}%.` : `The mark for the mastery check is ${WPM_NEEDED} words a minute at ${ACCURACY_NEEDED}% accuracy. Accuracy comes first: speed follows it.`}
          </Callout>
          <View style={t.actions}>
            <Button icon="reset" label="Type it again" onPress={() => go(at)} testID="drill-again" />
            {at + 1 < drills.length ? <Button kind="primary" icon="right" label="Next drill" onPress={() => go(at + 1)} testID="drill-next" /> : null}
          </View>
        </>
      ) : null}
      <Button small icon="bulb" label="How to place your fingers" onPress={onGuide} testID="drill-guide" style={{ alignSelf: "flex-start" }} />
      <Keyboard label="The home keys" only={(k) => k.y >= 1.5 && k.x < 15} lit={(k) => k.char !== undefined && (homeKeys as readonly string[]).includes(k.char)} />
      <Text style={t.muted}>The home keys of a real keyboard are lit: A S D F for the left hand, J K L and ; for the right. Each finger strikes its home key and the keys in the slanting column above and below it; the two index fingers also take the column beside them (R T G V B and Y U H N M).</Text>
    </Panel>
  );
}

// ------------------------------------------------------------------ keys and shortcuts

// One question answered on the drawn keyboard: a key tapped, or a
// combination built up by tapping the keys that are held, then the last key.
function KeyAsk({ q, onAnswer, marked }: { q: AnyQuestion; onAnswer: (right: boolean, said: string) => void; marked?: { right: boolean; said: string } }) {
  const t = useLabText();
  const [held, setHeld] = useState<ReadonlySet<Mod>>(new Set());
  const [tapped, setTapped] = useState<string | undefined>();
  const done = marked !== undefined;
  const strikeKey = (k: Key) => {
    if (done) return;
    if (q.kind === "shortcut" && isMod(k.name)) {
      const next = new Set(held);
      if (next.has(k.name)) next.delete(k.name); else next.add(k.name);
      setHeld(next);
      return;
    }
    setTapped(k.id);
    if (q.kind === "key") onAnswer(keyRight(q.q, k.id), k.name);
    else {
      const combo = comboOf(held, k.name.length === 1 ? k.name.toUpperCase() : k.name);
      onAnswer(shortcutRight(q.q, combo), comboSays(combo));
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <Text style={t.ask}>{askOf(q)}</Text>
      {q.kind === "shortcut" && !done ? (
        <Text style={t.muted} accessibilityLiveRegion="polite">
          {held.size === 0 ? "Tap the key or keys that are held down first (they stay down), then the last key." : `Held: ${[...held].join(" + ")}. Now the last key.`}
        </Text>
      ) : null}
      <Keyboard lit={(k) => isMod(k.name) && held.has(k.name)} onKey={strikeKey} right={marked?.right ? tapped : undefined} wrong={marked && !marked.right ? tapped : undefined} />
    </View>
  );
}

const answerOf = (q: AnyQuestion) => (q.kind === "key" ? (q.q.group ? groupName[q.q.group].toLowerCase() : (q.q.names as readonly string[])[0] as string) : comboSays(q.q.combo));
const askOf = (q: AnyQuestion) => (q.kind === "key" ? `Tap ${q.q.ask}.` : `${q.q.job}: which keys?`);

export const PRACTICE = { keys: 3, shortcuts: 5 };
export const CHECK = { keys: 4, shortcuts: 4 };

function KeysRound({ seed }: { seed: number }) {
  const t = useLabText();
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const qs = useMemo(() => keyRound(seed + turn * 37, PRACTICE.keys, PRACTICE.shortcuts), [seed, turn]);
  const [at, setAt] = useState(0);
  const [marked, setMarked] = useState<{ right: boolean; said: string } | undefined>();
  const [right, setRight] = useState(0);
  const q = qs[at];
  if (!q) {
    return (
      <Panel title={`${right} of ${qs.length} right`}>
        <Text style={t.muted}>{right === qs.length ? "A clean round. Try the mastery check." : "Go again: each round asks different ones."}</Text>
        <Button kind="primary" label="Another round" onPress={() => { setTurn((n) => n + 1); setAt(0); setRight(0); setMarked(undefined); }} testID="round-again" />
      </Panel>
    );
  }
  return (
    <Panel label={`Question ${at + 1} of ${qs.length}`}>
      <KeyAsk key={`${turn}-${at}`} q={q} marked={marked} onAnswer={(ok, said) => { setMarked({ right: ok, said }); if (ok) setRight((n) => n + 1); }} />
      {marked ? (
        <>
          <Callout tone={marked.right ? "success" : "danger"} title={marked.right ? `Right: ${marked.said}.` : `Not ${marked.said}. It is ${answerOf(q)}.`}>{q.q.why}</Callout>
          <Button kind="primary" icon="right" label={at + 1 >= qs.length ? "See my round" : "Next question"} testID="round-next"
            onPress={() => { if (at + 1 >= qs.length) record("basics", { kind: "practice" }); setAt(at + 1); setMarked(undefined); }} />
        </>
      ) : null}
    </Panel>
  );
}

function Practise({ seed }: { seed: number }) {
  const [what, setWhat] = useState<"desk" | "keys">("desk");
  return (
    <>
      <Segmented value={what} onChange={setWhat} options={[["desk", "Desktop jobs"], ["keys", "Keys and shortcuts"]]} />
      {what === "desk"
        ? <TaskSequence lab="basics" tasks={deskPractice} bench={deskBench} after="When these feel easy, take the mastery check." />
        : <KeysRound seed={seed} />}
    </>
  );
}

// The mastery check: a desktop job, a line to correct, eight keys and
// shortcuts, and a passage typed at speed. Nothing is marked until the end.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const t = useLabText();
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const [desk, setDesk] = useState<string[] | null>(null);
  const [line, setLine] = useState<string[] | null>(null);
  const [part, setPart] = useState(1);
  const qs = useMemo(() => keyRound(seed + 700 + turn * 41, CHECK.keys, CHECK.shortcuts), [seed, turn]);
  const [answers, setAnswers] = useState<{ right: boolean; said: string }[]>([]);
  const [typing, setTyping] = useState<Score | null>(null);
  const passage = passages[(seed + turn) % passages.length] as string;
  const deskTask = deskCheck[0] as (typeof deskCheck)[number];

  if (!started) {
    return (
      <CheckIntro lab={lab} onStart={() => setStarted(true)}>
        <Text style={t.muted}>{`The typing needs ${WPM_NEEDED} words a minute at ${ACCURACY_NEEDED}% accuracy. That is the mark for a keyboard, and it is not lowered for a phone: thumbs on glass can reach it, and a Bluetooth keyboard makes it the test it is at a computer.`}</Text>
      </CheckIntro>
    );
  }
  if (part === 1) {
    return (
      <Panel>
        <TaskBench key={`desk-${turn}`} task={{ ...deskTask, title: "Part 1 of 4" }} aided={false} bench={deskBench} onFinished={setDesk} />
        {desk !== null ? <Button kind="primary" icon="right" label="Go on to part 2" onPress={() => setPart(2)} testID="check-next" /> : null}
      </Panel>
    );
  }
  if (part === 2) {
    return (
      <Panel>
        <TaskBench key={`line-${turn}`} task={{ ...lineCheck, title: "Part 2 of 4" }} aided={false} bench={lineBench} onFinished={setLine} />
        {line !== null ? <Button kind="primary" icon="right" label="Go on to part 3" onPress={() => setPart(3)} testID="check-next" /> : null}
      </Panel>
    );
  }
  const q = qs[answers.length];
  if (part === 3 && q) {
    return (
      <Panel label={`Part 3 of 4: question ${answers.length + 1} of ${qs.length}`}>
        <KeyAsk key={`${turn}-${answers.length}`} q={q} onAnswer={(right, said) => setAnswers([...answers, { right, said }])} />
      </Panel>
    );
  }
  if (typing === null) {
    return (
      <Panel label="Part 4 of 4">
        <Text style={t.ask}>{`Type this passage: at least ${WPM_NEEDED} words a minute, at ${ACCURACY_NEEDED}% accuracy or better.`}</Text>
        <TypingBox key={turn} text={passage} onDone={(s) => {
          setTyping(s);
          record("basics", { kind: "check", passed: desk?.length === 0 && line?.length === 0 && answers.every((a) => a.right) && fastEnough(s) });
        }} />
      </Panel>
    );
  }
  const missed = qs.flatMap((x, i) => (answers[i]?.right ? [] : [{ q: x, said: answers[i]?.said ?? "" }]));
  const passed = desk?.length === 0 && line?.length === 0 && missed.length === 0 && fastEnough(typing);
  const bullets = (m: readonly string[] | null) => (m ?? []).map((x) => `• ${x}`).join("\n");
  return (
    <Verdict passed={passed} lab={lab} onAgain={() => { setTurn((n) => n + 1); setDesk(null); setLine(null); setAnswers([]); setTyping(null); setPart(1); }}>
      <Missed items={[
        { what: deskTask.ask, right: desk?.length === 0, detail: `This was not so when you finished:\n${bullets(desk)}` },
        { what: lineCheck.ask, right: line?.length === 0, detail: `This was not so when you finished:\n${bullets(line)}` },
        { what: `Keys and shortcuts: ${qs.length - missed.length} of ${qs.length} right.`, right: missed.length === 0,
          detail: missed.map((m) => `• ${askOf(m.q)} You gave ${m.said}. It is ${answerOf(m.q)}. ${m.q.q.why}`).join("\n") },
        { what: `Typing: ${typing.wpm} words a minute at ${typing.accuracy}% accuracy.`, right: fastEnough(typing), detail: `Needed: ${WPM_NEEDED} words a minute at ${ACCURACY_NEEDED}%.` },
      ]} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  line: { flexDirection: "row", alignItems: "center", minHeight: 52, paddingHorizontal: 12, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, backgroundColor: colors.input },
  lineText: { fontFamily: "monospace", fontSize: 20, color: colors.text },
  caret: { width: 2, height: 26, backgroundColor: colors.primary },
  stats: { flexDirection: "row", gap: 8 },
  figure: { flex: 1, backgroundColor: colors.well, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 },
  figureLabel: { color: colors.subtle, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase" },
  figureValue: { color: colors.text, fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  figureUnit: { color: colors.muted, fontSize: 11.5 },
  passage: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 12, backgroundColor: colors.input },
  passageText: { padding: 14, fontSize: 19, lineHeight: 30, color: colors.muted, fontFamily: "monospace" },
  // The box over the passage: it takes the taps and the typing, and draws nothing.
  over: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, color: "transparent", backgroundColor: "transparent", padding: 14, fontSize: 19, lineHeight: 30, fontFamily: "monospace",
    // The web build's box would otherwise ring itself when it has the keyboard.
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
    // Android draws an EditText's words even in a transparent colour, laid
    // out its own way: what was typed showed over the passage's second
    // line (Android cloud test, 2026-11-21). The box is invisible there
    // instead, and still takes the taps and the keys.
    ...(Platform.OS === "android" ? { opacity: 0 } : null) },
  right: { color: colors.okFg, backgroundColor: colors.okBg },
  wrong: { color: colors.onDanger, backgroundColor: colors.danger },
  // The next character is marked as with a highlighter: the same yellow in
  // both schemes, so its letter is in dark ink in both.
  next: { color: colors.paperInk, backgroundColor: "#fde9a8" },
}));
