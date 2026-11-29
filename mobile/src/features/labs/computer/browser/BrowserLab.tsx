// The browser on the phone (web/src/complabs/browser/BrowserLab.tsx): the
// moves one at a time, whole jobs with a checklist, and the mastery check:
// four jobs on a web not seen before, a different set at each attempt. The
// tasks and what is checked are the website's (tasks.ts).
import { useState } from "react";
import { Text, TextInput, View } from "react-native";

import { Button, Chip } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { CheckIntro, LabFrame, Missed, Panel, Verdict } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import { setAnswer, setPart, type Browser } from "./browser";
import { BrowserApp } from "./BrowserApp";
import { guided, masteryRound, practice } from "./tasks";
import { kinds, partNames, type Kind, type Part } from "./web";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

// What a task works on: the parts of an address to be named, or the
// browser, with a box for a fact found when the task asks for one.
const bench: Bench<Browser> = (b, change, locked) => (b.parts
  ? <UrlParts b={b} change={change} locked={locked} />
  : <WithAnswer b={b} change={change} locked={locked} />);

function WithAnswer({ b, change, locked }: { b: Browser; change: (b: Browser) => void; locked: boolean }) {
  const st = useSt();
  return (
    <View style={{ gap: 10 }}>
      {b.answer !== null ? (
        <View style={{ gap: 4 }}>
          <Text style={st.label}>Your answer</Text>
          <TextInput style={st.input} value={b.answer} editable={!locked} onChangeText={(v) => change(setAnswer(b, v))} autoCorrect={false} accessibilityLabel="Your answer" testID="answer" />
        </View>
      ) : null}
      <BrowserApp b={b} onChange={change} locked={locked} />
    </View>
  );
}

const textParts: readonly Exclude<Part, "kind">[] = ["protocol", "domain", "tld", "path", "file"];

function UrlParts({ b, change, locked }: { b: Browser; change: (b: Browser) => void; locked: boolean }) {
  const parts = b.parts!;
  const st = useSt();
  return (
    <View style={st.parts} accessibilityLabel="The parts of the address">
      <Text style={st.url} selectable>{parts.address}</Text>
      {textParts.map((p) => (
        <View key={p} style={{ gap: 4 }}>
          <Text style={st.label}>{partNames[p]}</Text>
          <TextInput style={st.input} value={parts.typed[p] ?? ""} editable={!locked} onChangeText={(v) => change(setPart(b, p, v))} autoCapitalize="none" autoCorrect={false} spellCheck={false}
            accessibilityLabel={partNames[p]} testID={`part-${p}`} />
        </View>
      ))}
      <View style={{ gap: 6 }} accessibilityLabel={partNames.kind}>
        <Text style={st.label}>{partNames.kind}</Text>
        <View style={st.chips}>
          {(Object.keys(kinds) as Kind[]).map((k) => <Chip key={k} label={kinds[k]} on={parts.typed.kind === k} onPress={() => { if (!locked) change(setPart(b, "kind", k)); }} testID={`kind-${k}`} />)}
        </View>
      </View>
    </View>
  );
}

export function BrowserLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("learn");
  // Which set of jobs the first check takes; each retake takes the next.
  const [start] = useState(() => seed ?? Math.floor(Date.now() / 1000));
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <TaskSequence key="learn" lab="browser" tasks={guided} showHow bench={bench} after="Those are the moves. Go on to Practise: whole jobs, with a checklist but no instructions." />}
      {tab === "practise" && <TaskSequence key="practise" lab="browser" tasks={practice} bench={bench} after="When this feels easy, take the mastery check." />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

// The shared TaskCheck with one difference: a retake is a different set of
// jobs, since a check passed by remembering last time's answers proves nothing.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  const tasks = masteryRound(seed + turn);
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const task = tasks[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (task) {
    const last = results.length + 1 >= tasks.length;
    return (
      <Panel>
        <TaskBench key={`${turn}-${task.id}`} task={{ ...task, title: `Job ${results.length + 1} of ${tasks.length}` }} aided={false} bench={bench} onFinished={setPending} />
        {pending !== null ? (
          <Button kind="primary" icon="right" label={last ? "See my result" : "Next job"} testID="check-next" onPress={() => {
            const all = [...results, pending];
            setResults(all);
            setPending(null);
            if (last) record(lab.id, { kind: "check", passed: all.every((m) => m.length === 0) });
          }} />
        ) : null}
      </Panel>
    );
  }
  const right = results.filter((m) => m.length === 0).length;
  return (
    <Verdict passed={right === tasks.length} lab={lab} score={`${right} of ${tasks.length}`} onAgain={() => { setTurn(turn + 1); setResults([]); }}>
      <Missed items={tasks.map((x, i) => ({ what: x.ask, right: (results[i] ?? []).length === 0, detail: (results[i] ?? []).map((m) => `• ${m}`).join("\n") }))} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  label: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  parts: { gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well },
  url: { fontFamily: "monospace", fontSize: 15, color: colors.text, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
