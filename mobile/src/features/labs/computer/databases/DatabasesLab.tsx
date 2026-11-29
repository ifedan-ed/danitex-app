// Databases on the phone (web/src/complabs/databases/DatabasesLab.tsx): the
// moves one at a time on a real small database, whole databases with a
// checklist, and the mastery check, unaided. The tasks and what is checked
// are the website's (tasks.ts); the SQL runs in the app itself (sql.ts), so
// nothing has to be fetched first.
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Button, Card } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import { computerPracticalsRoute, type LabInfo } from "../catalogue";
import { CheckIntro, LabFrame, Missed, Panel, Verdict } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import { DatabaseApp } from "./DatabaseApp";
import type { Db } from "./db";
import { guided, masteryFor, practice } from "./tasks";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

const bench: Bench<Db> = (db, change, locked) => <DatabaseApp db={db} onChange={change} locked={locked} />;

export function DatabasesLab({ lab }: { lab: LabInfo }) {
  const st = useSt();
  const colors = useColors();
  const [tab, setTab] = useState<Tab>("learn");
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <TaskSequence key="learn" lab="databases" tasks={guided} showHow bench={bench} after="Those are the moves. Go on to Practise: whole databases, with a checklist but no instructions." />}
      {tab === "practise" && (
        <>
          <TaskSequence key="practise" lab="databases" tasks={practice} bench={bench} after="When these feel easy, take the mastery check." />
          <Card onPress={() => router.push(computerPracticalsRoute as never)} style={st.more} testID="databases-more">
            <Icon name="flask" size={20} color={colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.moreName}>SQL marked as in the examination</Text>
              <Text style={st.moreText}>The Computer Studies and Data Processing practicals have SQL steps run in SQLite, with UPDATE, DELETE and HAVING.</Text>
            </View>
            <Icon name="right" size={18} color={colors.subtle} />
          </Card>
        </>
      )}
      {tab === "check" && <Check lab={lab} />}
    </LabFrame>
  );
}

// The mastery check, as the website's: three unseen tasks, each checked
// once, the result at the end; each retake gives the other version of
// every task (the shared TaskCheck keeps one list for every retake).
function Check({ lab }: { lab: LabInfo }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [sitting, setSitting] = useState(0);
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const tasks = masteryFor(sitting);
  const task = tasks[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (task) {
    const last = results.length + 1 >= tasks.length;
    return (
      <Panel>
        <TaskBench key={`${sitting}-${task.id}`} task={{ ...task, title: `Task ${results.length + 1} of ${tasks.length}` }} aided={false} bench={bench} onFinished={setPending} />
        {pending !== null ? (
          <Button kind="primary" icon="right" label={last ? "See my result" : "Next task"} testID="check-next" onPress={() => {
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
    <Verdict passed={right === tasks.length} lab={lab} score={`${right} of ${tasks.length}`} onAgain={() => { setSitting((s) => s + 1); setResults([]); }}>
      <Missed items={tasks.map((x, i) => ({ what: x.ask, right: (results[i] ?? []).length === 0, detail: (results[i] ?? []).map((m) => `• ${m}`).join("\n") }))} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  more: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  moreName: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  moreText: { color: colors.muted, fontSize: 14, lineHeight: 19 },
}));
