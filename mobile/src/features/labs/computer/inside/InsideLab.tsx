// Inside the computer on the phone (web/src/complabs/inside/InsideLab.tsx):
// the parts named and explained, the computer built part by part (tap a
// part in the tray, then tap its place in the case) and switched on, the
// devices plugged into the back, and the mastery check: a build with no
// numbers or suggestions and no wrong move, then eight parts and ports
// found on unlabelled drawings.
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";

import { Icon } from "@/components/Icon";

import { Button, tap } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { Callout, CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import {
  allPlugged, complete, devices, fit, insideNames, onBoard, partOf, parts, plug, portOf, ports, powerOn, quiz, slotName,
  type Fitted, type InsideId, type PartId, type Plugged, type PortId, type PowerOn, type Question, type SlotId,
} from "./assembly";
import { CaseFigure, PartThumb, PortsFigure } from "./CaseFigure";

type Tab = "explore" | "build" | "ports" | "check";
const tabs = [
  { value: "explore", label: "Explore" }, { value: "build", label: "Build it" },
  { value: "ports", label: "Plug it in" }, { value: "check", label: "Mastery check" },
] as const;

const everything: Fitted = new Set(parts.map((x) => x.id));
const nothing: Fitted = new Set();
const insideIds = insideNames.map((x) => x.id);
const nameOf = Object.fromEntries(insideNames.map((x) => [x.id, x.name])) as Record<InsideId, string>;
export const QUESTIONS = 8;

export function InsideLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("explore");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "explore" && <Explore />}
      {tab === "build" && <BuildPractice />}
      {tab === "ports" && <Ports />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

type Said = { tone: "info" | "danger" | "success"; text: string };
function SaidLine({ said }: { said: Said }) {
  const t = useLabText();
  const colors = useColors();
  const c = said.tone === "danger" ? colors.dangerFg : said.tone === "success" ? colors.okFg : colors.muted;
  return <Text style={[t.body, { color: c }]} accessibilityLiveRegion="polite">{said.text}</Text>;
}

/** A numbered list to pick from, under a drawing: a finger finds a row more
 * easily than a small part of the drawing. */
function Legend<T extends string>({ items, chosen, onPick }: { items: readonly { id: T; name: string }[]; chosen?: T; onPick?: (id: T) => void }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  return (
    <View style={st.legend}>
      {items.map((x, i) => (
        <Pressable key={x.id} disabled={!onPick} onPress={() => { tap(); onPick?.(x.id); }} style={[st.legendRow, chosen === x.id && st.legendOn]}
          accessibilityRole={onPick ? "button" : undefined} accessibilityState={{ selected: chosen === x.id }}>
          <View style={[st.n, chosen === x.id && { backgroundColor: colors.primary }]}><Text style={[st.nText, chosen === x.id && { color: colors.primaryFg }]}>{i + 1}</Text></View>
          <Text style={[t.body, { flex: 1 }]}>{x.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// The finished computer with every part numbered: choose one to read what it does.
function Explore() {
  const [chosen, setChosen] = useState<InsideId>("motherboard");
  const [lifted, setLifted] = useState(false);
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const part = insideNames.find((x) => x.id === chosen) as (typeof insideNames)[number];
  const pick = (id: InsideId) => { setChosen(id); if (id === "cpu") setLifted(true); };
  return (
    <>
      <Panel>
        <CaseFigure fitted={everything} lifted={lifted} label="Inside the system unit" spots={{ ids: insideIds, onPick: pick, chosen, names: nameOf, numbered: true }} />
        <View style={st.toggle}>
          <View style={{ flex: 1 }}><Text style={t.body}>Lift the heat sink off</Text><Text style={t.muted}>The processor is underneath it.</Text></View>
          <Switch value={lifted} onValueChange={setLifted} trackColor={{ true: colors.primary, false: colors.borderStrong }} accessibilityLabel="Lift the heat sink off" />
        </View>
        <Text style={t.muted}>This is a desktop computer&apos;s system unit with its side panel off. The back of the case is on the left. A laptop has the same parts, made smaller.</Text>
      </Panel>
      <Panel label={`Part ${insideIds.indexOf(chosen) + 1}`} title={part.name}>
        <Text style={t.body}>{part.does}</Text>
      </Panel>
      <Panel title="The parts">
        <Legend items={insideNames} chosen={chosen} onPick={pick} />
      </Panel>
    </>
  );
}

// The bench where the computer is built: choose a part from the tray, then
// the place it goes. Aided, the places are numbered and named and the next
// sensible part is suggested; unaided, there is only the case.
export function BuildBench({ aided, onBooted }: { aided: boolean; onBooted?: (slips: number) => void }) {
  const [fitted, setFitted] = useState<Fitted>(nothing);
  const [holding, setHolding] = useState<PartId | null>(null);
  const [said, setSaid] = useState<Said>({ tone: "info", text: "Choose a part from the tray, then tap where it goes in the case." });
  const [slips, setSlips] = useState(0);
  const [power, setPower] = useState<PowerOn | null>(null);
  const st = useSt();
  const t = useLabText();
  const booted = power?.works === true;
  const next = parts.find((x) => !fitted.has(x.id) && x.needs.every((n) => fitted.has(n.part)));
  const shownSlots = (Object.keys(slotName) as SlotId[]).filter((s) => !onBoard.includes(s) || fitted.has("motherboard"));

  const offer = (slot: SlotId) => {
    if (booted) return;
    if (!holding) { setSaid({ tone: "info", text: `That is the ${slotName[slot].toLowerCase()}. Choose a part from the tray first.` }); return; }
    const r = fit(fitted, holding, slot);
    if (!r.ok) { setSlips((n) => n + 1); setSaid({ tone: "danger", text: r.why }); return; }
    setFitted(r.fitted);
    setPower(null);
    setSaid({ tone: "success", text: `${partOf(holding).name} fitted. ${partOf(holding).does}` });
    setHolding(null);
  };
  const pressPower = () => {
    const r = powerOn(fitted);
    setPower(r);
    if (r.works) onBooted?.(slips);
    else setSlips((n) => n + 1);
  };
  const reset = () => { setFitted(nothing); setHolding(null); setPower(null); setSlips(0); setSaid({ tone: "info", text: "The case is empty again. Choose a part from the tray." }); };

  return (
    <>
      <Panel>
        <CaseFigure fitted={fitted} label="The open case" power={booted ? "on" : "off"} slots={booted ? undefined : { onPick: offer, armed: holding !== null, numbered: aided }} />
        <SaidLine said={said} />
        {/* The tray right under the case, scrolling sideways: the part held
            and the place it goes are on the screen together. */}
        <Text style={t.micro}>Parts tray</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tray}>
          {parts.map((x) => {
            const on = holding === x.id;
            const done = fitted.has(x.id);
            return (
              <Pressable key={x.id} disabled={done || booted} style={[st.trayItem, on && st.trayOn, done && { opacity: 0.45 }]}
                onPress={() => { tap(); setHolding(on ? null : x.id); setSaid({ tone: "info", text: on ? "Put back in the tray." : `You are holding the ${x.name}. Tap where it goes in the case.` }); }}
                accessibilityRole="button" accessibilityState={{ selected: on, disabled: done || booted }} accessibilityLabel={`${x.name}${done ? ", fitted" : ""}`} testID={`part-${x.id}`}>
                <PartThumb id={x.id} />
                <Text style={st.trayText} numberOfLines={2}>{x.name}</Text>
                <Text style={[st.fitted, !done && { opacity: 0 }]}>Fitted</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {aided && next && !booted ? <Text style={t.muted}>{`If you are stuck: ${next.name} can go in now.`}</Text> : null}
      </Panel>
      <Panel>
        <View style={t.actions}>
          <Button kind={complete(fitted) ? "primary" : "outline"} icon="plug" label="Press the power button" onPress={pressPower} disabled={booted} testID="power" />
          <Button icon="reset" label="Take it all out" onPress={reset} />
        </View>
        {power ? <Callout tone={power.works ? "success" : "warning"} title={power.title}>{power.says}</Callout> : null}
        {aided && !booted ? <Legend items={shownSlots.map((s) => ({ id: s, name: slotName[s] }))} /> : null}
      </Panel>
    </>
  );
}

function BuildPractice() {
  const { record } = computerProgress.use();
  return <BuildBench aided onBooted={() => record("inside", { kind: "practice" })} />;
}

// The back of the computer: each device is plugged into the port its plug fits.
function Ports() {
  const [plugged, setPlugged] = useState<Plugged>({});
  const [holding, setHolding] = useState<string | null>(null);
  const [chosen, setChosen] = useState<PortId>("usb");
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [said, setSaid] = useState<Said>({ tone: "info", text: "Choose a device, then the port its cable goes in. Or choose a port to read what it is for." });
  const pick = (port: PortId) => {
    setChosen(port);
    if (!holding) return;
    const r = plug(plugged, holding, port);
    if (!r.ok) { setSaid({ tone: "danger", text: r.why }); return; }
    setPlugged(r.plugged);
    setSaid({ tone: "success", text: `${(devices.find((d) => d.id === holding) as { name: string }).name} plugged into the ${portOf(port).name}.` });
    setHolding(null);
  };
  const port = portOf(chosen);
  return (
    <>
      <Panel>
        <PortsFigure label="The back of the system unit" plugged={plugged} onPick={pick} armed={holding !== null} named numbered chosen={chosen} />
        <SaidLine said={said} />
        <Text style={t.micro}>Devices to plug in</Text>
        <View style={st.devices}>
          {devices.map((d) => {
            const on = holding === d.id;
            return (
              <Pressable key={d.id} style={[st.device, on && st.trayOn, plugged[d.id] && st.deviceIn]} accessibilityRole="button" accessibilityState={{ selected: on }}
                accessibilityLabel={`${d.name}${plugged[d.id] ? `, in the ${portOf(plugged[d.id] as PortId).name}` : ""}`} testID={`device-${d.id}`}
                onPress={() => { tap(); setHolding(on ? null : d.id); setSaid({ tone: "info", text: on ? "Put down." : `${d.plug}. Tap its port.` }); }}>
                {plugged[d.id] ? <Icon name="check" size={15} color={colors.okFg} /> : null}
                <Text style={st.deviceText}>{d.name}</Text>
              </Pressable>
            );
          })}
        </View>
        {allPlugged(plugged) ? <Callout tone="success" title="Everything is connected.">On a real computer the power cord goes in last, and the mains is switched on only when everything else is plugged in.</Callout> : null}
        <Button small icon="reset" label="Unplug everything" style={{ alignSelf: "flex-start" }} onPress={() => { setPlugged({}); setHolding(null); }} />
      </Panel>
      <Panel title={port.name}>
        <Text style={t.body}>{port.does}</Text>
        <Text style={t.muted}>{`It looks like this: ${port.looks}.`}</Text>
        <Legend items={ports} chosen={chosen} onPick={setChosen} />
      </Panel>
    </>
  );
}

// One question: find what is described on the unlabelled drawing.
function Ask({ question, onAnswer }: { question: Question; onAnswer: (right: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const t = useLabText();
  const answer = (id: string) => { if (picked === null) setPicked(id); };
  const marks = picked === null ? undefined : { [question.id]: "right" as const, ...(picked !== question.id ? { [picked]: "wrong" as const } : {}) };
  return (
    <>
      <Text style={t.ask}>{`Tap ${question.ask}.`}</Text>
      {question.on === "inside"
        ? <CaseFigure fitted={everything} lifted label="Inside the system unit, with no names: tap a part" spots={{ ids: insideIds, onPick: answer, numbered: false, marked: marks }} />
        : <PortsFigure label="The back of the system unit, with no names: tap a port" onPick={answer} named={false} marked={marks} />}
      {picked !== null ? (
        <>
          <Callout tone={picked === question.id ? "success" : "danger"} title={picked === question.id ? "Right." : `Not quite. It is the ${question.name}, marked in green.`}>
            {`${question.name}. ${question.note}`}
          </Callout>
          <Button kind="primary" icon="right" label="Next" onPress={() => onAnswer(picked === question.id)} testID="ask-next" />
        </>
      ) : null}
    </>
  );
}

function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const [slips, setSlips] = useState<number | null>(null);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [asking, setAsking] = useState(false);
  const t = useLabText();
  const questions = useMemo(() => quiz(QUESTIONS, seed + turn * 53), [seed, turn]);
  const q = questions[answers.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (!asking) {
    return (
      <>
        <Panel label="Part 1 of 2">
          <Text style={t.ask}>Build the computer and switch it on.</Text>
          {slips !== null ? (
            <>
              <Text style={t.muted}>It boots. Now the questions.</Text>
              <Button kind="primary" icon="right" label="Go on to part 2" onPress={() => setAsking(true)} testID="check-part2" />
            </>
          ) : null}
        </Panel>
        <BuildBench key={turn} aided={false} onBooted={setSlips} />
      </>
    );
  }
  if (q) {
    return (
      <Panel label={`Part 2 of 2 · question ${answers.length + 1} of ${QUESTIONS}`}>
        <Ask key={`${turn}-${answers.length}`} question={q} onAnswer={(right) => {
          const all = [...answers, right];
          setAnswers(all);
          if (all.length === QUESTIONS) record("inside", { kind: "check", passed: slips === 0 && all.every(Boolean) });
        }} />
      </Panel>
    );
  }
  const right = answers.filter(Boolean).length;
  return (
    <Verdict passed={slips === 0 && right === QUESTIONS} lab={lab} score={`${right} of ${QUESTIONS}`}
      onAgain={() => { setTurn((x) => x + 1); setSlips(null); setAnswers([]); setAsking(false); }}>
      <Text style={t.body}>{slips === 0 ? "You built the computer without a wrong move." : `Building it, ${slips === 1 ? "one move was" : `${slips} moves were`} refused or the power button was pressed too soon.`}</Text>
      <Missed items={questions.map((m, i) => ({ what: `${m.name}.`, right: !!answers[i], detail: m.note }))} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  legend: { gap: 4 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 8, borderRadius: 10 },
  legendOn: { backgroundColor: colors.primarySoft },
  n: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.text, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  nText: { color: colors.text, fontWeight: "800", fontSize: 13 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12 },
  tray: { gap: 8, paddingRight: 4 },
  trayItem: { width: 104, alignItems: "center", gap: 4, padding: 8, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  trayOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  trayText: { color: colors.text, fontSize: 13, fontWeight: "600", textAlign: "center", minHeight: 34 },
  fitted: { color: colors.okFg, fontSize: 12, fontWeight: "700" },
  devices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  device: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  deviceIn: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  deviceText: { color: colors.text, fontSize: 14.5, fontWeight: "600" },
}));
