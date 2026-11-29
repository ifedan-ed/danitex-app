// Booting on the phone (web/src/complabs/boot/BootLab.tsx): the boot
// sequence stage by stage on a drawn monitor, the boot order changed on a
// BIOS setup screen worked with on-screen keys, practice, and the mastery
// check. The website's real-keyboard shortcuts are left out: a phone has
// the same keys as buttons under the screen.
import { useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";

import { Button, Segmented } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles } from "@/lib/theme";
import { computerLabRoute, type LabInfo } from "../catalogue";
import { Callout, CheckIntro, Choices, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import {
  answerLabel, biosCheckTasks, biosTasks, bootFrom, coldBoot, deviceName, isRight, jumbled, lead, moved, optionsOf, orderRight, press, rightOrder, round, stageOf, stages, warmBoot,
  type BiosKey, type BiosWorld, type StageId,
} from "./boot";

type Tab = "sequence" | "bios" | "practise" | "check";
const tabs = [
  { value: "sequence", label: "The boot sequence" }, { value: "bios", label: "BIOS setup" },
  { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" },
] as const;

export function BootLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("sequence");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "sequence" && <Sequence />}
      {tab === "bios" && (
        <TaskSequence lab="boot" tasks={biosTasks} showHow bench={biosBench}
          after="That is the boot order. Go on to Practise: the sequence, the faults and the ways of starting and stopping." />
      )}
      {tab === "practise" && <Practise seed={start} />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

type Look = "dark" | "text" | "os" | "desk";
const screenColour: Record<Look, string> = { dark: "#05080a", text: "#05080a", os: "#0d2740", desk: "#1d5a8a" };

// A monitor, with what is on its screen. The screen is dark, as a monitor is.
export function Monitor({ label, on, look = "dark", children }: { label: string; on: boolean; look?: Look; children?: ReactNode }) {
  const st = useSt();
  return (
    <View style={st.monitor} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={[st.screen, { backgroundColor: screenColour[look] }]}>{children}</View>
      <View style={st.chin}><View style={[st.led, on && st.ledOn]} /></View>
      <View style={st.neck} /><View style={st.foot} />
    </View>
  );
}

function StageScreen({ stage }: { stage: StageId | "off" | "ready" }) {
  const st = useSt();
  if (stage === "off" || stage === "power") return null;
  if (stage === "ready") {
    return (
      <View style={{ flex: 1 }}>
        <View style={{ padding: 10, gap: 8 }}>{[0, 1, 2].map((i) => <View key={i} style={st.icon} />)}</View>
        <View style={st.taskbar}><View style={st.start} /><Text style={st.taskText}>Ready for use</Text></View>
      </View>
    );
  }
  if (stage === "os") {
    return (
      <View style={st.centre}>
        <View style={st.logo}>{["#4fa3e0", "#7cc47f", "#f2c14e", "#e5735f"].map((c) => <View key={c} style={{ width: 18, height: 18, backgroundColor: c }} />)}</View>
        <Text style={st.centreText}>Loading the operating system</Text>
        <Text style={[st.centreText, { letterSpacing: 4, fontSize: 9 }]}>● ● ●</Text>
      </View>
    );
  }
  if (stage === "login") {
    return (
      <View style={st.centre}>
        <View style={st.avatar} />
        <Text style={[st.centreText, { fontWeight: "800" }]}>Ada</Text>
        <Text style={st.password}>••••••••</Text>
        <Text style={st.centreText}>Checking the password</Text>
      </View>
    );
  }
  return <Text style={st.screenText}>{stageOf(stage).screen.join("\n")}</Text>;
}

// The boot sequence, one stage at a time: what happens, what is checked,
// what is on the screen and what goes wrong there.
function Sequence() {
  const t = useLabText();
  const [mode, setMode] = useState<"cold" | "warm">("cold");
  // -1 is off (or, for a warm boot, running and about to restart); stages.length is the desktop.
  const [at, setAt] = useState(-1);
  const first = mode === "cold" ? 0 : 1;
  const stage = stages[at];
  const ready = at >= stages.length;
  const label = at < 0 ? (mode === "cold" ? "The monitor: the computer is off" : "The monitor: the computer is running") : ready ? "The monitor: the desktop, ready for use" : `The monitor during: ${stage?.name}`;
  const look: Look = at < 0 ? (mode === "warm" ? "desk" : "dark") : ready ? "desk" : stage?.id === "post" || stage?.id === "firmware" || stage?.id === "loader" ? "text" : stage?.id === "power" ? "dark" : "os";
  return (
    <>
      <Segmented value={mode} onChange={(m) => { setMode(m); setAt(-1); }} options={[["cold", "Cold boot"], ["warm", "Warm boot"]]} />
      <Panel title={at < 0 ? (mode === "cold" ? "The computer is off" : "The computer is on and is to be restarted") : ready ? "The desktop: booting is finished" : `Stage ${at + 1} of ${stages.length}: ${stage?.name}`}>
        <Monitor label={label} on={at >= 0 || mode === "warm"} look={look}>
          <StageScreen stage={at < 0 ? (mode === "warm" ? "ready" : "off") : ready ? "ready" : (stage as (typeof stages)[number]).id} />
        </Monitor>
        <Text style={t.muted}>{mode === "cold" ? coldBoot : warmBoot}</Text>
        <View style={t.actions}>
          {at < 0 ? <Button kind="primary" icon={mode === "cold" ? "plug" : "reset"} label={mode === "cold" ? "Press the power button" : "Choose Restart"} onPress={() => setAt(first)} testID="boot-start" /> : null}
          {at >= 0 && !ready ? <Button kind="primary" icon="right" label={at + 1 >= stages.length ? "Finish booting" : "Next stage"} onPress={() => setAt(at + 1)} testID="boot-next" /> : null}
          {at >= 0 ? <Button icon="reset" label="Start again" onPress={() => setAt(-1)} /> : null}
        </View>
      </Panel>
      {stage ? (
        <Panel title={stage.name}>
          <Text style={t.body}>{stage.does}</Text>
          <Text style={t.body}><Text style={{ fontWeight: "800" }}>What is checked. </Text>{stage.checks}</Text>
          {mode === "warm" && stage.id === "post" ? <Text style={t.muted}>In a warm boot the self-test is shortened or left out: the hardware was tested when the computer was switched on.</Text> : null}
          <Text style={[t.h, { fontSize: 16 }]}>When it fails here</Text>
          {stage.failures.map((f) => (
            <View key={f.sign} style={{ gap: 4 }}>
              <Text style={t.body}><Text style={{ fontWeight: "800" }}>{f.sign}</Text>{` ${f.cause}`}</Text>
              {f.inside ? <Button small icon="right" label="Make this fault in Inside the computer" style={{ alignSelf: "flex-start" }} onPress={() => router.push(computerLabRoute("inside") as never)} /> : null}
            </View>
          ))}
        </Panel>
      ) : null}
      <Panel title="The stages of booting">
        {stages.map((s, i) => {
          const skipped = mode === "warm" && i === 0;
          return (
            <Button key={s.id} small kind={i === at ? "primary" : "quiet"} disabled={skipped} label={`${i + 1}. ${s.name}${skipped ? " (skipped)" : i < at ? " ✓" : ""}`}
              onPress={() => setAt(i)} style={{ justifyContent: "flex-start" }} />
          );
        })}
      </Panel>
      {at < 0 ? <Callout tone="info" title="Booting is loading the operating system into main memory (RAM).">A computer can do nothing useful until that is done. The program that begins it is kept in ROM, because RAM is empty when the power comes on.</Callout> : null}
      {ready ? <Callout tone="success" title="The computer is ready for use.">Six stages, always in this order. A fault is found by asking how far the computer got: what was the last thing it showed?</Callout> : null}
    </>
  );
}

// The BIOS setup screen: the boot order, the keys that change it, and, once
// it is left, what the computer then starts from.
function BiosScreen({ world, onChange, locked }: { world: BiosWorld; onChange: (w: BiosWorld) => void; locked: boolean }) {
  const st = useSt();
  const t = useLabText();
  const { bios, machine } = world;
  const key = (k: BiosKey) => { if (!locked) onChange({ machine, bios: press(bios, k) }); };
  const result = bootFrom(machine, bios.saved);
  const changed = bios.order.some((d, i) => d !== bios.saved[i]);
  const holds = (d: string) => (d === "usb"
    ? machine.usb === "installer" ? "installer flash drive" : machine.usb === "data" ? "flash drive of documents" : "empty port"
    : d === "dvd" ? machine.dvd === "rescue" ? "rescue disc" : machine.dvd === "music" ? "music disc" : "no disc"
      : d === "hdd" ? machine.hdd === "os" ? "operating system installed" : "blank" : "no boot server");
  return (
    <View style={{ gap: 12 }}>
      <View style={st.bios} accessibilityLabel={bios.open ? "BIOS setup screen" : "The computer starting"}>
        {bios.open ? (
          <>
            <Text style={st.biosTitle}>BIOS Setup Utility</Text>
            <View style={st.biosMenu}>{["Main", "Boot", "Security", "Exit"].map((m) => <Text key={m} style={[st.biosText, m === "Boot" ? st.biosMenuOn : { color: "#a9b8dc" }]}>{m}</Text>)}</View>
            <Text style={[st.biosText, { color: "#ffe27a" }]}>{`Boot order${changed ? " (changed, not saved)" : ""}`}</Text>
            {bios.order.map((d, i) => (
              <View key={d} style={[st.biosRow, i === bios.cursor && st.biosCursor]} accessibilityState={{ selected: i === bios.cursor }}>
                <Text style={[st.biosText, { width: 24 }, i === bios.cursor && st.biosCursorText]}>{`${i + 1}.`}</Text>
                <Text style={[st.biosText, { width: 92 }, i === bios.cursor && st.biosCursorText]}>{deviceName[d]}</Text>
                <Text style={[st.biosText, st.biosHolds, i === bios.cursor && st.biosCursorText]}>{holds(d)}</Text>
              </View>
            ))}
            <Text style={st.biosKeys}>↑ ↓ Select · + − Change order · F10 Save and exit · Esc Exit without saving</Text>
          </>
        ) : (
          <>
            <Text style={st.biosTitle}>Starting</Text>
            {result.tried.map((x) => <Text key={x.device} style={st.biosText}>{x.says}</Text>)}
            <Text style={[st.biosText, { color: "#ffe27a", fontWeight: "800" }]} accessibilityLiveRegion="polite">{result.says}</Text>
            <Text style={st.biosKeys}>Press Del to enter Setup</Text>
          </>
        )}
      </View>
      {!locked ? (
        bios.open ? (
          <View style={st.keys}>
            <Key label="↑" a11y="Up arrow: highlight the device above" onPress={() => key("up")} />
            <Key label="↓" a11y="Down arrow: highlight the device below" onPress={() => key("down")} />
            <Key label="+" a11y="Plus: move the device up the order" onPress={() => key("raise")} />
            <Key label="−" a11y="Minus: move the device down the order" onPress={() => key("lower")} />
            <Button small kind="primary" label="F10 Save and exit" onPress={() => key("save")} testID="bios-save" />
            <Button small label="Esc Exit without saving" onPress={() => key("exit")} />
          </View>
        ) : <Button small label="Del Enter Setup" onPress={() => key("enter")} style={{ alignSelf: "flex-start" }} />
      ) : null}
      <Text style={t.muted}>The key that opens Setup is chosen by the maker (often Del, F2, F10 or Esc) and is shown for a moment on the first screen.</Text>
    </View>
  );
}

function Key({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return <Button small label={label} accessibilityLabel={a11y} onPress={onPress} style={{ minWidth: 52 }} testID={`key-${a11y.split(":")[0]}`} />;
}

const biosBench: Bench<BiosWorld> = (world, change, locked) => <BiosScreen world={world} onChange={change} locked={locked} />;

// The stages in the order the learner has put them, with buttons to move each.
function Ordering({ order, onOrder, marks, locked }: { order: readonly StageId[]; onOrder: (o: StageId[]) => void; marks?: boolean; locked?: boolean }) {
  const st = useSt();
  const t = useLabText();
  return (
    <View style={{ gap: 6 }} accessibilityLabel="Your order">
      {order.map((id, i) => {
        const right = rightOrder[i] === id;
        return (
          <View key={id} style={[st.orderRow, marks && (right ? st.okRow : st.badRow)]}>
            <Text style={st.orderN}>{i + 1}</Text>
            <Text style={[t.body, { flex: 1 }]}>{stageOf(id).name}</Text>
            {!locked ? (
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Button small icon="up" label="" accessibilityLabel={`Move ${stageOf(id).name} up`} disabled={i === 0} onPress={() => onOrder(moved(order, i, -1))} style={st.move} />
                <Button small icon="down" label="" accessibilityLabel={`Move ${stageOf(id).name} down`} disabled={i === order.length - 1} onPress={() => onOrder(moved(order, i, 1))} style={st.move} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export const PRACTICE = { faults: 3, actions: 2, kinds: 2 };
export const CHECK = { faults: 2, actions: 2, kinds: 1 };

// Practice: the order, marked as often as wanted; then mixed questions, each
// answered with the reason at once.
function Practise({ seed }: { seed: number }) {
  const t = useLabText();
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [order, setOrder] = useState<StageId[]>(() => jumbled(seed));
  const [marked, setMarked] = useState(false);
  const qs = useMemo(() => round(seed + turn * 13, PRACTICE.faults, PRACTICE.actions, PRACTICE.kinds), [seed, turn]);
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState<string | undefined>();
  const [score, setScore] = useState(0);
  const ordered = orderRight(order);
  const q = qs[at];
  return (
    <>
      <Panel title="Put the stages of booting in order">
        <Text style={t.muted}>From the press of the power button to a computer ready for use. Move each stage up or down, then check.</Text>
        <Ordering order={order} onOrder={(o) => { setOrder(o); setMarked(false); }} marks={marked} locked={marked && ordered} />
        {marked ? (
          <Callout tone={ordered ? "success" : "danger"} title={ordered ? "Right: that is the boot sequence." : "Not yet. The stages marked are not in their place."}>
            {ordered ? "Power, self-test, boot device, loader, operating system, log in." : "Think of what each stage needs: nothing can be tested without power, no device can be searched before the test passes, and nobody can log in before the operating system is loaded."}
          </Callout>
        ) : null}
        {!(marked && ordered) ? <Button kind="primary" label="Check my order" onPress={() => setMarked(true)} testID="order-check" /> : null}
        {marked && ordered ? <Button icon="reset" label="Mix them up again" onPress={() => { setOrder(jumbled(seed + turn + 101)); setMarked(false); }} /> : null}
      </Panel>
      <Panel label={q ? `Question ${at + 1} of ${qs.length}` : undefined}>
        {q ? (
          <>
            <Text style={t.ask}>{q.ask}</Text>
            <Text style={t.muted}>{lead[q.kind]}</Text>
            <Choices options={optionsOf(q)} chosen={chosen} disabled={chosen !== undefined} label={lead[q.kind]}
              marks={chosen !== undefined ? { right: q.answer, wrong: isRight(q, chosen) ? undefined : chosen } : undefined}
              onChoose={(v) => { setChosen(v); if (isRight(q, v)) setScore((s) => s + 1); }} />
            {chosen !== undefined ? (
              <>
                <Callout tone={isRight(q, chosen) ? "success" : "danger"} title={isRight(q, chosen) ? "Right." : `No: ${answerLabel(q)}.`}>{q.why}</Callout>
                <Button kind="primary" icon="right" label={at + 1 >= qs.length ? "See my round" : "Next question"} testID="question-next"
                  onPress={() => { if (at + 1 >= qs.length) record("boot", { kind: "practice" }); setAt(at + 1); setChosen(undefined); }} />
              </>
            ) : null}
          </>
        ) : (
          <>
            <Text style={t.h}>{`${score} of ${qs.length} right`}</Text>
            <Text style={t.muted}>{score === qs.length ? "A clean round. Try the mastery check." : "Go again: each round asks different ones."}</Text>
            <Button kind="primary" label="Another round" onPress={() => { setTurn((x) => x + 1); setAt(0); setScore(0); setChosen(undefined); }} />
          </>
        )}
      </Panel>
    </>
  );
}

// The mastery check: the order, one BIOS change and five questions, with
// nothing marked until the end.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const t = useLabText();
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const [order, setOrder] = useState<StageId[]>(() => jumbled(seed + 7));
  const [part, setPart] = useState<1 | 2 | 3 | 4>(1);
  const [biosMissed, setBiosMissed] = useState<string[] | null>(null);
  const qs = useMemo(() => round(seed + 900 + turn * 29, CHECK.faults, CHECK.actions, CHECK.kinds), [seed, turn]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | undefined>();
  const task = biosCheckTasks[turn % biosCheckTasks.length] as (typeof biosCheckTasks)[number];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (part === 1) {
    return (
      <Panel label="Part 1 of 3">
        <Text style={t.ask}>Put the stages of booting in order, from the press of the power button to a computer ready for use.</Text>
        <Ordering order={order} onOrder={setOrder} />
        <Button kind="primary" icon="right" label="That is my order: go on" onPress={() => setPart(2)} testID="check-order-done" />
      </Panel>
    );
  }
  if (part === 2) {
    return (
      <Panel>
        <TaskBench key={`${turn}-${task.id}`} task={{ ...task, title: "Part 2 of 3" }} aided={false} bench={biosBench} onFinished={setBiosMissed} />
        {biosMissed !== null ? <Button kind="primary" icon="right" label="Go on to part 3" onPress={() => setPart(3)} testID="check-part3" /> : null}
      </Panel>
    );
  }
  const q = qs[answers.length];
  if (part === 3 && q) {
    return (
      <Panel label={`Part 3 of 3: question ${answers.length + 1} of ${qs.length}`}>
        <Text style={t.ask}>{q.ask}</Text>
        <Text style={t.muted}>{lead[q.kind]}</Text>
        <Choices options={optionsOf(q)} chosen={chosen} onChoose={setChosen} label={lead[q.kind]} />
        <Button kind="primary" icon="right" disabled={chosen === undefined} label={answers.length + 1 >= qs.length ? "See my result" : "Next question"} testID="check-q-next" onPress={() => {
          const all = [...answers, chosen as string];
          setAnswers(all);
          setChosen(undefined);
          if (all.length === qs.length) {
            record("boot", { kind: "check", passed: orderRight(order) && biosMissed?.length === 0 && qs.every((x, i) => isRight(x, all[i])) });
            setPart(4);
          }
        }} />
      </Panel>
    );
  }
  const missed = qs.flatMap((x, i) => (isRight(x, answers[i]) ? [] : [{ q: x, said: optionsOf(x).find((o) => o.value === answers[i])?.label ?? "" }]));
  const passed = orderRight(order) && biosMissed?.length === 0 && missed.length === 0;
  return (
    <Verdict passed={passed} lab={lab} onAgain={() => { setTurn((x) => x + 1); setOrder(jumbled(seed + 7 + (turn + 1) * 3)); setPart(1); setBiosMissed(null); setAnswers([]); }}>
      <Missed items={[
        { what: "The boot sequence.", right: orderRight(order), detail: <Ordering order={order} onOrder={() => undefined} marks locked /> },
        { what: task.ask, right: biosMissed?.length === 0, detail: (biosMissed ?? []).map((m) => `• ${m}`).join("\n") },
        ...qs.map((x, i) => ({ what: x.ask, right: isRight(x, answers[i]), detail: `You chose ${missed.find((m) => m.q.id === x.id)?.said}. It is ${answerLabel(x)}. ${x.why}` })),
      ]} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  monitor: { alignItems: "center", width: "100%" },
  screen: { width: "100%", aspectRatio: 16 / 10, borderWidth: 9, borderBottomWidth: 0, borderColor: "#232a2f", borderTopLeftRadius: 10, borderTopRightRadius: 10, overflow: "hidden" },
  chin: { width: "100%", height: 20, backgroundColor: "#232a2f", borderBottomLeftRadius: 10, borderBottomRightRadius: 10, alignItems: "flex-end", justifyContent: "center", paddingRight: 14 },
  led: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#3a4449" },
  ledOn: { backgroundColor: "#53d17c" },
  neck: { width: "14%", height: 22, backgroundColor: "#c3ccd2" },
  foot: { width: "36%", height: 9, borderRadius: 5, backgroundColor: "#c3ccd2", borderWidth: 1, borderColor: "#8f9ba3" },
  screenText: { color: "#d5dde2", fontFamily: "monospace", fontSize: 11, lineHeight: 17, padding: 10 },
  centre: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  centreText: { color: "#e8eef2", fontSize: 12, textAlign: "center" },
  logo: { width: 36, height: 36, flexDirection: "row", flexWrap: "wrap", borderRadius: 7, overflow: "hidden" },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#9bb7cc" },
  password: { color: "#e8eef2", backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: 18, paddingVertical: 3, borderRadius: 4 },
  icon: { width: 20, height: 20, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.75)" },
  taskbar: { marginTop: "auto", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: "rgba(8,20,30,0.8)" },
  start: { width: 13, height: 13, borderRadius: 3, backgroundColor: "#4fa3e0" },
  taskText: { color: "#e8eef2", fontSize: 11 },
  bios: { backgroundColor: "#0b2a6b", borderWidth: 7, borderColor: "#232a2f", borderRadius: 8, padding: 10, gap: 4 },
  biosTitle: { textAlign: "center", backgroundColor: "#b9c3d6", color: "#0b2a6b", fontWeight: "800", fontFamily: "monospace", fontSize: 13, paddingVertical: 2 },
  biosMenu: { flexDirection: "row", gap: 16, borderBottomWidth: 1, borderBottomColor: "#5b77b8", paddingBottom: 4 },
  biosMenuOn: { color: "#fff", fontWeight: "800", textDecorationLine: "underline" },
  biosText: { color: "#e6ebf5", fontFamily: "monospace", fontSize: 12.5, lineHeight: 18 },
  biosRow: { flexDirection: "row", alignItems: "center", paddingVertical: 4, paddingHorizontal: 4 },
  biosCursor: { backgroundColor: "#e6ebf5" },
  biosCursorText: { color: "#0b2a6b", fontWeight: "800" },
  biosHolds: { flex: 1, fontSize: 11, opacity: 0.85 },
  biosKeys: { borderTopWidth: 1, borderTopColor: "#5b77b8", paddingTop: 6, marginTop: 4, color: "#a9b8dc", fontFamily: "monospace", fontSize: 10.5, lineHeight: 15 },
  keys: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  orderRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  okRow: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  badRow: { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg },
  orderN: { width: 22, textAlign: "center", color: colors.muted, fontWeight: "800" },
  move: { width: 44, paddingHorizontal: 0, gap: 0 },
}));
