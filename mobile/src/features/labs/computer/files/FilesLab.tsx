// Files and folders on the phone (web/src/complabs/files/FilesLab.tsx): the
// moves one at a time with how each is done, whole jobs with a checklist,
// and the mastery check with neither. A job that ends with a path to type
// asks for it under the window. Work is checked from where the files and
// folders end up, never from which buttons were pressed.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";

import { Button } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { Callout, CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { Checklist, HowList, Stepper } from "../TaskScreens";
import { FileManager } from "./FileManager";
import { HOME } from "./fs";
import { check, guided, mastery, pathRight, practice, type Task, type World } from "./tasks";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

export function FilesLab({ lab }: { lab: LabInfo }) {
  const [tab, setTab] = useState<Tab>("learn");
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <Sequence key="learn" tasks={guided} showHow />}
      {tab === "practise" && <Sequence key="practise" tasks={practice} />}
      {tab === "check" && <Check lab={lab} />}
    </LabFrame>
  );
}

// Every task starts in the learner's own folder, with its places listed.
const startOf = (task: Task): World => ({ fs: task.start(), cwd: HOME });
const leafOf = (path: string) => path.split("/").pop() as string;

/** What a finished task left undone, the typed path included. Pure, so tested. */
export function missedOfTask(task: Task, world: World, typed: string): string[] {
  const result = check(task, world);
  const missed = result.conditions.filter((c) => !c.met).map((c) => c.says);
  if (task.pathOf !== undefined && !pathRight(task, world.fs, typed).right) {
    missed.push(result.done ? `The full path of ${leafOf(task.pathOf)} was not exact` : `The full path of ${leafOf(task.pathOf)}`);
  }
  return missed;
}

function TaskBench({ task, aided, showHow, onFinished }: { task: Task; aided: boolean; showHow?: boolean; onFinished: (missed: string[]) => void }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [world, setWorld] = useState<World>(() => startOf(task));
  const [how, setHow] = useState(Boolean(showHow));
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [typed, setTyped] = useState("");
  const [pathSaid, setPathSaid] = useState<{ right: boolean; answer: string } | null>(null);
  const result = check(task, world);
  const asksPath = task.pathOf !== undefined;
  const finished = aided ? result.done && (!asksPath || pathSaid?.right === true) : verdict !== null;

  const submitPath = () => {
    const said = pathRight(task, world.fs, typed);
    setPathSaid(said);
    if (aided && said.right) onFinished([]);
  };
  const change = (w: World) => {
    if (verdict !== null) return;
    setWorld(w);
    if (aided && !asksPath && !result.done && check(task, w).done) onFinished([]);
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={t.micro}>{task.title}</Text>
      <Text style={t.ask}>{task.ask}</Text>
      {/* The file manager straight after the instruction, as in TaskScreens. */}
      <FileManager world={world} onChange={change} />
      {aided ? <Checklist items={result.conditions} /> : null}
      {aided && how && task.how.length > 0 ? <HowList steps={task.how} /> : null}
      <View style={t.actions}>
        {aided && !how ? <Button small icon="bulb" label="Show me how" onPress={() => setHow(true)} /> : null}
        {verdict === null && !finished ? <Button small icon="reset" label="Start this task again" onPress={() => { setWorld(startOf(task)); setPathSaid(null); setTyped(""); }} /> : null}
      </View>
      {aided && result.done && !asksPath ? <Callout tone="success" title="Done: everything is where it should be." /> : null}
      {asksPath && (aided ? result.done : verdict === null) ? (
        <View style={{ gap: 8 }}>
          <Text style={t.body}>{aided
            ? `The files are right. Now type the full path of ${leafOf(task.pathOf as string)}, starting from the drive letter.`
            : `When the work is done, type the full path of ${leafOf(task.pathOf as string)} here, starting from the drive letter.`}</Text>
          <TextInput value={typed} onChangeText={(v) => { setTyped(v); if (aided) setPathSaid(null); }} placeholder="C:\…" placeholderTextColor={colors.subtle} selectionColor={colors.primary}
            autoCapitalize="none" autoCorrect={false} spellCheck={false} editable={!(aided && pathSaid?.right === true)} style={st.path}
            onSubmitEditing={() => { if (aided && typed.trim()) submitPath(); }} accessibilityLabel="The full path" testID="path-field" />
          {aided && pathSaid?.right !== true ? <Button kind="primary" label="Check the path" disabled={typed.trim() === ""} onPress={submitPath} testID="path-check" /> : null}
        </View>
      ) : null}
      {aided && pathSaid ? (
        <Callout tone={pathSaid.right ? "success" : "danger"} title={pathSaid.right ? "Right: that is its full path." : "Not the path."}>
          {pathSaid.right
            ? "A path names the drive, then every folder on the way down, then the file, with a backslash between each."
            : "Start with the drive letter and a colon, then each folder you would open to reach it, then the file's name, with a backslash (\\) between each. The address bar shows the path of the open folder."}
        </Callout>
      ) : null}
      {!aided && verdict === null ? (
        <Button kind="primary" label="I have finished: check my work" testID="task-finished" onPress={() => {
          const missed = missedOfTask(task, world, typed);
          setVerdict(missed.length === 0);
          onFinished(missed);
        }} />
      ) : null}
      {!aided && verdict !== null ? <Text style={t.muted}>Taken. It is marked at the end.</Text> : null}
    </View>
  );
}

// Tasks one after another, each finished before the next is offered.
function Sequence({ tasks, showHow }: { tasks: readonly Task[]; showHow?: boolean }) {
  const { record } = computerProgress.use();
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const task = tasks[at] as Task;
  const last = at + 1 >= tasks.length;
  const t = useLabText();
  return (
    <Panel>
      <Stepper items={tasks} at={at} done={done} onPick={setAt} />
      <TaskBench key={task.id} task={task} aided showHow={showHow} onFinished={() => {
        const all = new Set([...done, task.id]);
        if (all.size === tasks.length && done.size < tasks.length) record("files", { kind: "practice" });
        setDone(all);
      }} />
      {done.has(task.id) ? (last
        ? <Text style={t.muted}>{showHow ? "Those are all the moves. Go on to Practise: whole jobs, with a checklist but no instructions." : "When these feel easy, take the mastery check."}</Text>
        : <Button kind="primary" icon="right" label="Next task" onPress={() => setAt(at + 1)} testID="task-next" />) : null}
    </Panel>
  );
}

// The mastery check: three tasks not met before, no checklist, no "how".
function Check({ lab }: { lab: LabInfo }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const task = mastery[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (task) {
    const last = results.length + 1 >= mastery.length;
    return (
      <Panel>
        <TaskBench key={`${turn}-${task.id}`} task={{ ...task, title: `Task ${results.length + 1} of ${mastery.length}` }} aided={false} onFinished={setPending} />
        {pending !== null ? (
          <Button kind="primary" icon="right" label={last ? "See my result" : "Next task"} testID="check-next" onPress={() => {
            const all = [...results, pending];
            setResults(all);
            setPending(null);
            if (last) record("files", { kind: "check", passed: all.every((m) => m.length === 0) });
          }} />
        ) : null}
      </Panel>
    );
  }
  const right = results.filter((m) => m.length === 0).length;
  return (
    <Verdict passed={right === mastery.length} lab={lab} score={`${right} of ${mastery.length}`} onAgain={() => { setTurn((x) => x + 1); setResults([]); }}>
      <Missed items={mastery.map((x, i) => ({ what: x.ask, right: (results[i] ?? []).length === 0, detail: (results[i] ?? []).map((m) => `• ${m}`).join("\n") }))} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  path: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 15, color: colors.text, backgroundColor: colors.input, fontFamily: "monospace" },
}));
