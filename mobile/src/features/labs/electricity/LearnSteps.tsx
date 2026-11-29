// What each lesson teaches, a step at a time: the words of
// web/src/electricity/LearnSteps.tsx (keep the two in step), on the app's
// own pieces. Where a step has a board, the learner does something on it
// and the explanation of what happened comes after they have seen it.
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Text, TextInput, View } from "react-native";

import { Button } from "@/components/ui";
import { makeStyles, palettes, useColors, useScheme } from "@/lib/theme";
import { DAYS, TARIFF, bill, hoursTyped, household, naira, unitsPerDay } from "./bill";
import { Board, type View_ } from "./Board";
import { brightness, ofKind, showAmps, showVolts, solve, state, type Board as BoardT, type Kind } from "./circuit";
import { EarthFigure, PlugFigure, VIGraph, WaterFigure } from "./Figures";
import type { LessonId } from "./lessons";
import { After, B, F, Goal, I, P, Pairs, Table, Ul } from "./Prose";
import { boards, drivingCells, inSeries, isLit, litBulbs, measuresCurrent, measuresPd } from "./tasks";

/** A board with something to try on it. What it shows is explained once it has been seen. */
function Try({ start, tray, goal, done, after, readout }: {
  start: BoardT; tray: readonly Kind[]; goal: string; done: (b: BoardT, view: View_) => boolean; after: ReactNode; readout?: (b: BoardT) => ReactNode;
}) {
  const [board, setBoard] = useState(start);
  const [view, setView] = useState<View_>("conventional");
  const [reached, setReached] = useState(false);
  if (!reached && done(board, view)) setReached(true);
  return (
    <>
      <Goal done={reached}>{goal}</Goal>
      <Board board={board} onBoard={setBoard} tray={tray} start={start} onView={setView} />
      {readout?.(board)}
      {reached ? <After>{after}</After> : null}
    </>
  );
}

/** A small line of muted text, for inside a step's body (a plain function, so it cannot call hooks itself). */
function Small({ children }: { children: ReactNode }) {
  const st = useSt();
  return <Text style={st.cellSub}>{children}</Text>;
}

/** The blue box a result is shown in, for inside a step's body. */
function InfoBox({ label, children }: { label: string; children: ReactNode }) {
  const st = useSt();
  return <View style={st.billBox} accessibilityLabel={label} accessibilityLiveRegion="polite">{children}</View>;
}

const bulbAmps = (b: BoardT, id = "bulb1") => Math.abs(solve(b).amps[id] ?? 0);

/** The resistor with both meters: each number of cells gives a reading, and V ÷ I is the same for all. */
function OhmReadings() {
  const [board, setBoard] = useState<BoardT>(boards.meteredResistor);
  const [rows, setRows] = useState<Record<number, { volts: number; amps: number }>>({});
  const s = solve(board);
  const cells = drivingCells(board, s).length;
  const ok = ofKind(board, "ammeter").some((m) => measuresCurrent(board, m.id, "resistor1")) && ofKind(board, "voltmeter").some((m) => measuresPd(board, m.id, "resistor1"));
  const ammeter = ofKind(board, "ammeter")[0];
  const voltmeter = ofKind(board, "voltmeter")[0];
  if (ok && ammeter && voltmeter && cells >= 1 && !rows[cells]) {
    setRows({ ...rows, [cells]: { volts: Math.abs(s.pd[voltmeter.id] as number), amps: Math.abs(s.amps[ammeter.id] as number) } });
  }
  const all = [1, 2, 3].every((n) => rows[n]);
  return (
    <>
      <Goal done={all}>Take a reading with one cell, then two, then three. Put each new cell in place of a wire: one below the first cell, one along the bottom.</Goal>
      <Board board={board} onBoard={setBoard} tray={["wire", "cell"]} start={boards.meteredResistor} />
      <Table label="Your readings" head={["Cells", "P.d.", "Current", "V ÷ I"]} numeric={[1, 2, 3]}
        rows={[1, 2, 3].map((n) => {
          const r = rows[n];
          return [String(n), r ? showVolts(r.volts) : "not yet", r ? showAmps(r.amps) : "", r ? `${(r.volts / r.amps).toFixed(1)} Ω` : ""];
        })} />
      {all ? (
        <After>
          <P>Each cell added raised the p.d. across the resistor, and the current rose in step with it. Divide any p.d. by its current and the answer is the same: 10.0 Ω. That constant is the resistor’s resistance.</P>
          <P>The p.d. is not quite 1.5 V for each cell, because every cell loses a little inside itself and the ammeter takes a little. That does not matter: the voltmeter reads what is really across the resistor, and that is the V in V ÷ I.</P>
        </After>
      ) : null}
    </>
  );
}

/** The household's bill, with the hours and the tariff to change. */
function BillCalculator() {
  const st = useSt();
  const colors = useColors();
  const scheme = useScheme();
  const field = { selectionColor: colors.primary, keyboardAppearance: scheme } as const;
  const [hours, setHours] = useState<string[]>(() => household.map((a) => String(a.hours)));
  const [tariff, setTariff] = useState(String(TARIFF));
  const list = household.map((a, i) => ({ ...a, hours: hoursTyped(hours[i] ?? "") }));
  const rate = Math.max(0, Number(tariff) || 0);
  const total = bill(list, DAYS, rate);
  return (
    <>
      <Table label="A month’s electricity" head={["Appliance and power", "Hours a day", "kWh a day"]} numeric={[2]}
        rows={list.map((a, i) => [
          <View key="n"><Text style={st.cellName}>{a.count > 1 ? `${a.count} ${a.name}` : a.name}</Text><Text style={st.cellSub}>{a.count > 1 ? `${a.count} × ${a.watts} W` : `${a.watts} W`}</Text></View>,
          <TextInput key="h" value={hours[i] ?? ""} keyboardType="decimal-pad" accessibilityLabel={`Hours a day: ${a.name}`} style={st.input} {...field}
            onChangeText={(v) => setHours(hours.map((h, k) => (k === i ? v : h)))} />,
          unitsPerDay(a).toFixed(2),
        ])}
        foot={["Each day", "", total.perDay.toFixed(2)]} />
      <View style={st.tariff}>
        <Text style={[st.cellName, { flex: 1 }]}>Tariff, in naira for each kWh</Text>
        <TextInput value={tariff} onChangeText={setTariff} keyboardType="decimal-pad" accessibilityLabel="Tariff, in naira for each kWh" style={[st.input, { width: 96 }]} {...field} />
      </View>
      <View style={st.billBox} accessibilityLabel="The bill" accessibilityLiveRegion="polite">
        <P>Units in {DAYS} days = {total.perDay.toFixed(2)} kWh × {DAYS} = <B>{total.units.toFixed(1)} kWh</B></P>
        <P>Cost = {total.units.toFixed(1)} kWh × {naira(rate)} = <B>{naira(Math.round(total.cost))}</B></P>
      </View>
    </>
  );
}

export interface Step { title: string; body: () => ReactNode }

export const steps: Record<LessonId, readonly Step[]> = {
  basics: [
    {
      title: "A complete circuit",
      body: () => (
        <>
          <P>This is a circuit board. The symbol on the left, a long thin line beside a short thick one, is a cell: one 1.5 V torch battery. The circle with a cross in it is a bulb. The lines are wires. At the top is a switch, and it is open.</P>
          <P>The tray above the board holds the parts. To add one, choose it in the tray and tap an empty gap between two terminals. Tap a part on the board to turn it round, change it or take it off.</P>
          <Try start={boards.openLoop} tray={["wire", "cell", "bulb", "switch"]} goal="Tap the switch on the board to close it."
            done={(b) => litBulbs(b).length > 0}
            after={(
              <>
                <P>The bulb lit the moment the path was complete: from one terminal of the cell, through the switch and the bulb, back to the other terminal. That unbroken loop of conductors is a circuit.</P>
                <P>Tap the switch again. The bulb goes out at once, although the cell is still joined to it on one side. A gap anywhere stops the flow everywhere. A bulb joined to a cell by one wire will never light.</P>
                <P>The moving dots are a picture of the flow. Count them into the bulb and out of it: as many leave as enter. Nothing is used up in the bulb except energy, as the next steps show.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "Charge and current",
      body: () => (
        <>
          <P>Everything is made of atoms, and atoms contain charged particles: protons, which are positive, and electrons, which are negative. In a metal some electrons are free to move from atom to atom. They are in the wire all the time, whether a cell is connected or not.</P>
          <P>Charge is measured in coulombs (C). When charge flows, there is an electric current. The current is the charge that passes a point each second:</P>
          <F says="current = charge ÷ time. Current in amperes (A), charge in coulombs (C), time in seconds (s). 1 A is 1 C every second.">I = Q ÷ t, and so Q = I × t</F>
          <P>The bulb here takes 0.20 A. In 10 seconds, 0.20 × 10 = 2 C passes through it.</P>
          <P>There are two directions to know. Conventional current is drawn from the + terminal of the cell, round the circuit, to the − terminal. Every diagram, every rule and every examination answer uses this direction. The electrons in the wires really drift the other way, from − to +, because they are negative: the − terminal repels them and the + terminal attracts them. The convention was fixed before the electron was discovered, and it was kept.</P>
          <Try start={boards.loop} tray={[]} goal="Under the board, change the flow to Electrons, and watch the dots turn round."
            done={(_, view) => view === "electrons"}
            after={<P>Same circuit, same current, described in two ways. Positive charge going one way and negative charge going the other are the same current. Use conventional current, + to −, unless a question asks about electrons.</P>} />
        </>
      ),
    },
    {
      title: "Voltage: the push",
      body: () => (
        <>
          <P>A cell does not make charge. It gives energy to the charge that is already there and pushes it round. The energy the cell gives to each coulomb is its electromotive force (e.m.f.). A new dry cell has an e.m.f. of 1.5 V.</P>
          <P>As the charge goes through the bulb it gives that energy up, as heat and light. The energy each coulomb gives up between two points is the potential difference (p.d.) between them. Voltage is the everyday word for it.</P>
          <F says="p.d. = energy ÷ charge. P.d. in volts (V), energy in joules (J), charge in coulombs (C). 1 V is 1 J for every coulomb.">V = W ÷ Q</F>
          <Try start={boards.loop} tray={["wire", "cell"]} goal="Add a second cell: tap the wire at the bottom left, take it off the board, choose Cell and tap the gap."
            done={(b) => drivingCells(b).length === 2 && bulbAmps(b) > 0.3}
            after={(
              <>
                <P>Two cells in series, facing the same way, push with 1.5 + 1.5 = 3 V. Each coulomb now carries twice the energy, the current is larger and the bulb is much brighter.</P>
                <P>Tap one of the cells and turn it round. The two now push against each other and cancel: no current at all. Cells in a torch or a radio must all face the same way, + to −.</P>
                <P>A third cell would be too much for this 1.5 V bulb: the current would burn out its filament. That is what happens to an appliance connected to a voltage higher than it was made for.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "Resistance",
      body: () => (
        <>
          <P>Everything the current passes through opposes it to some degree. This opposition is resistance. It is found by dividing the p.d. across a thing by the current through it:</P>
          <F says="resistance = p.d. ÷ current. Resistance in ohms (Ω).">R = V ÷ I</F>
          <P>A copper connecting wire has so little resistance that it is taken as none. The thin filament of the bulb has much more, 7 Ω here, which is why it is the filament that gets white hot and not the wires. A resistor is a part made to have a known resistance; the one in the tray is 10 Ω.</P>
          <P>Conductors, such as metals and graphite, have low resistance. Insulators, such as plastic, rubber, glass and dry wood, have a resistance so high that almost no current passes; they are what keep the current inside the wire.</P>
          <Try start={boards.loop} tray={["wire", "resistor"]} goal="Take a wire out of the loop and put the resistor in its place."
            done={(b) => ofKind(b, "resistor").some((r) => inSeries(b, r.id, "bulb1"))}
            after={(
              <>
                <P>The bulb is dimmer. The cell’s push is the same, but there is more resistance in the path, so less current flows: 1.5 V ÷ (0.5 + 7 + 10) Ω = 0.086 A in place of 0.20 A. (The 0.5 Ω is the cell’s own small resistance.)</P>
                <P>More push, more current. More resistance, less current. Lesson 4 makes that exact.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "The water picture, and its limits",
      body: () => (
        <>
          <P>It helps to picture a circuit as water pumped round a closed loop of pipe.</P>
          <WaterFigure />
          <Pairs pairs={[
            ["The pump", "the cell: it does not make water, it pushes round the water that is there"],
            ["Water flowing, litres a second", "current, coulombs a second"],
            ["Pressure difference", "p.d.: the push between two points"],
            ["A narrow pipe", "a resistance: the same push drives less flow through it"],
            ["A closed tap", "an open switch"],
          ]} />
          <P>The picture gets these things right: the flow is the same all the way round a single loop; nothing is used up; a bigger push or a wider pipe gives more flow.</P>
          <P>It is only a picture, and it goes wrong in three places.</P>
          <Ul items={[
            "Cut a pipe and water pours out. Cut a wire and nothing pours out: the current simply stops everywhere. Charge needs a complete circuit.",
            "Water takes time to arrive from the pump. A bulb lights at once, however long the wires, although the electrons themselves drift slower than a millimetre a second. The wire is already full of electrons and they all start moving together, as a whole bicycle chain moves when you push a pedal.",
            "An empty pipe has to be filled first. A wire is never empty.",
          ]} />
          <P>Use the picture to get a feeling for current, p.d. and resistance. Use the definitions and formulas to answer questions.</P>
        </>
      ),
    },
  ],
  series: [
    {
      title: "Bulbs in series",
      body: () => (
        <>
          <P>Two bulbs are in series when they are joined one after the other, so that there is a single path and the current passes through one and then the other.</P>
          <P>The two circles marked A are ammeters. An ammeter reads the current passing through it (lesson 3 is about using one). One is before the first bulb and one is between the two bulbs.</P>
          <P>Look at three things before you touch anything: how bright the bulbs are compared with one bulb on one cell; what the two ammeters read; and that the two bulbs are equally bright.</P>
          <Try start={boards.series} tray={[]} goal="One bulb blows. Tap bulb 1 and break its filament."
            done={(b) => b.some((p) => p.kind === "bulb" && p.blown)}
            after={(
              <>
                <P>Both bulbs went out. In series there is only one path, and a break anywhere in it stops the current everywhere. Old strings of festival lights were wired this way: one dead bulb and the whole string was dark. Fit a new bulb to carry on.</P>
                <P>What you saw before that is true of every series circuit:</P>
                <Ul items={[
                  "The current is the same at every point. Both ammeters read 0.103 A. The first bulb does not use any current up.",
                  "The p.d. is shared. The cell’s voltage is divided between the bulbs, about 0.7 V each here, because they are alike.",
                  "The resistances add. Two 7 Ω filaments in a row are 14 Ω, so the current is about half what one bulb takes, and each bulb is dim.",
                ]} />
              </>
            )} />
        </>
      ),
    },
    {
      title: "Bulbs in parallel",
      body: () => (
        <>
          <P>Two bulbs are in parallel when each is joined by its own path straight across the supply, side by side like the rungs of a ladder. The current from the cell divides at a junction, part goes through each bulb, and the parts join again.</P>
          <P>Ammeter 1, by the cell, reads the whole current the cell supplies. Ammeter 2 is in the second bulb’s branch and reads that branch’s current alone.</P>
          <Try start={boards.parallel} tray={[]} goal="One bulb blows. Tap bulb 1 and break its filament."
            done={(b) => b.some((p) => p.kind === "bulb" && p.blown) && litBulbs(b).length > 0}
            after={(
              <>
                <P>The other bulb stayed lit. Its branch is still a complete path across the cell. Fit a new bulb and look at the ammeters again.</P>
                <Ul items={[
                  "The p.d. is the same across each branch. Both ends of each bulb are joined by wire to the cell, so each has the cell’s full p.d. and each is about as bright as one bulb alone.",
                  "The current divides, and the branch currents add up to the total. Ammeter 1 reads 0.369 A; ammeter 2 reads 0.184 A, about half of it, because the two branches are alike.",
                  "The combined resistance is less than either bulb’s. Two paths let more current through than one, so the cell supplies nearly twice the current.",
                ]} />
                <P>“About as bright”, not exactly: the cell has a small resistance of its own (0.5 Ω here), and when it supplies more current it loses a little more of its voltage inside itself. Lesson 3 measures this.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "Why a house is wired in parallel",
      body: () => (
        <>
          <P>Every lamp and every socket in a house is connected in parallel, between the same two supply wires. This small circuit is wired the same way: two rails from the supply, and each lamp between them with its own switch.</P>
          <Try start={boards.house} tray={[]} goal="Switch one lamp off by tapping the switch below it."
            done={(b) => litBulbs(b).length === 1 && ofKind(b, "switch").some((sw) => sw.open)}
            after={(
              <>
                <P>The other lamp did not notice. That is the first of three reasons for parallel wiring:</P>
                <Ul items={[
                  "Each appliance has its own switch and works whether the others are on or off.",
                  "Each appliance gets the full mains p.d., about 230 V in Nigeria (many past questions use 240 V or 220 V), which is what it is made for. In series they would have to share it.",
                  "If one fails, the rest keep working.",
                ]} />
                <P>The price is that every appliance switched on adds its own current to the total coming into the house. Too many on one cable and the cable overheats. Lesson 6 is about what protects it.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "Adding resistances",
      body: () => (
        <>
          <P>Resistors in series: the current must pass through each in turn, so the resistances add.</P>
          <F says="in series">R = R₁ + R₂ + R₃ + …</F>
          <P>Resistors in parallel: each is one more path, so the combined resistance is less than the smallest of them.</P>
          <F says="in parallel. For two resistors this gives R = (R₁ × R₂) ÷ (R₁ + R₂): product over sum.">1/R = 1/R₁ + 1/R₂ + 1/R₃ + …</F>
          <P>Take 4 Ω and 12 Ω. In series: 4 + 12 = 16 Ω. In parallel: (4 × 12) ÷ (4 + 12) = 48 ÷ 16 = 3 Ω, less than the 4 Ω.</P>
          <Table label="Series and parallel compared" head={["", "In series", "In parallel"]} rows={[
            ["Current", "The same through each", "Divides; the branch currents add up to the total"],
            ["P.d.", "Shared; the p.d.s add up to the total", "The same across each"],
            ["Resistance", "R₁ + R₂: more than the largest", "1/R = 1/R₁ + 1/R₂: less than the smallest"],
            ["One part fails", "Everything stops", "The rest carry on"],
          ]} />
        </>
      ),
    },
  ],
  meters: [
    {
      title: "The ammeter goes in series",
      body: () => (
        <>
          <P>An ammeter counts the charge passing through itself each second. To measure the current in a bulb, all the charge that goes through the bulb must go through the ammeter too. So the circuit is broken at some point and the ammeter is put in the gap: in series.</P>
          <P>An ammeter is made with a very low resistance (0.05 Ω here), so that putting it in hardly changes the current it is there to measure. Here it reads 0.199 A. Without it the current would be 0.200 A.</P>
          <P>On a real moving-coil ammeter the red (+) terminal must be on the side that leads to the + terminal of the cell, or the needle is pushed backwards. The meters on this board read the same either way round.</P>
          <Try start={boards.ammeterLoop} tray={["wire", "ammeter"]} goal="Move the ammeter: take it off, put a wire in its place, then put the ammeter in place of a wire on the other side of the bulb."
            done={(b) => ofKind(b, "ammeter").some((m) => m.edge !== "h12" && measuresCurrent(b, m.id, "bulb1"))}
            after={<P>The same reading. In a series circuit the current is the same everywhere, so it does not matter on which side of the bulb the ammeter goes, as long as it is in the loop.</P>} />
        </>
      ),
    },
    {
      title: "The mistake: an ammeter across a bulb",
      body: () => (
        <>
          <P>The bulb is lit. Two wires lead from its two ends to an empty gap on the right. Anything put in that gap is connected across the bulb, in parallel with it.</P>
          <P>Learners often put the ammeter there, as if it were a voltmeter. See what a real ammeter does.</P>
          <Try start={boards.loopWithLeads} tray={["ammeter", "wire"]} goal="Choose Ammeter and tap the empty gap on the right, across the bulb."
            done={(b) => b.some((p) => p.kind === "ammeter" && p.blown)}
            after={(
              <>
                <P>The ammeter’s fuse blew. Across the bulb, the ammeter is a path of almost no resistance from one side of the cell to the other. Nearly all the current takes it: 1.5 V ÷ (0.5 + 0.05) Ω is about 2.7 A, in place of 0.2 A. For an instant the bulb goes out, because the current bypasses it, and then the meter’s fuse melts to save the meter. A meter without a fuse would burn out.</P>
                <P>With its fuse gone the ammeter is just a gap, and the bulb is lit again. An ammeter is never connected across a part or across a cell.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "The voltmeter goes across",
      body: () => (
        <>
          <P>A p.d. is between two points. So a voltmeter is joined to those two points: across the part, in parallel with it. Nothing in the circuit is disconnected to do it.</P>
          <P>A voltmeter is made with a very high resistance (10 000 Ω here), so that almost no current leaves the circuit to pass through it.</P>
          <Try start={boards.loopWithLeads} tray={["voltmeter", "wire"]} goal="Choose Voltmeter and tap the empty gap on the right, across the bulb."
            done={(b) => ofKind(b, "voltmeter").some((m) => measuresPd(b, m.id, "bulb1"))}
            after={<P>It reads 1.40 V: the p.d. across the bulb. The bulb is as bright as before, because the voltmeter takes only 0.00014 A for itself. Nothing was harmed and nothing was changed.</P>} />
        </>
      ),
    },
    {
      title: "The mistake: a voltmeter in series",
      body: () => (
        <>
          <P>Now the opposite mistake: the voltmeter put into the loop, as if it were an ammeter.</P>
          <Try start={boards.loop} tray={["voltmeter", "wire"]} goal="Take a wire out of the loop and put the voltmeter in its place."
            done={(b) => state(b).kind === "trickle"}
            after={(
              <>
                <P>The bulb is out and the voltmeter reads 1.50 V, nearly the whole e.m.f. of the cell.</P>
                <P>The voltmeter’s 10 000 Ω is now in the only path. The current is 1.5 V ÷ 10 007.5 Ω = 0.00015 A, far too little to warm the filament. And since the voltmeter has nearly all the resistance in the loop, it has nearly all the cell’s voltage across it.</P>
                <P>No harm is done, but nothing works, and the reading is not the p.d. across the bulb. A voltmeter is never connected in series.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "E.m.f. and terminal p.d.",
      body: () => (
        <>
          <P>Here the voltmeter is across the cell itself. The switch to the bulb is open, so the cell is supplying no current (but for the voltmeter’s own tiny one). Read the voltmeter, then close the switch and read it again.</P>
          <Try start={boards.cellAndVoltmeter} tray={[]} goal="Read the voltmeter. Then tap the switch to close it, and read it again."
            done={(b) => isLit(b, "bulb1")}
            after={(
              <>
                <P>With no current drawn, the voltmeter read 1.50 V: the cell’s e.m.f. With the bulb taking 0.20 A, it reads 1.40 V: the p.d. across the cell’s terminals has fallen.</P>
                <P>A cell has a resistance of its own, its internal resistance <I>r</I> (0.5 Ω here). The current has to pass through the cell as well as the bulb, and driving 0.20 A through 0.5 Ω takes 0.20 × 0.5 = 0.10 V. These are the lost volts.</P>
                <F says="e.m.f. = terminal p.d. + lost volts. Here 1.50 = 1.40 + 0.20 × 0.5.">E = V + Ir</F>
                <P>As a cell runs down its internal resistance grows. That is why a weak battery can still show nearly its full voltage with nothing connected and yet fail to light a torch.</P>
              </>
            )} />
        </>
      ),
    },
  ],
  ohm: [
    {
      title: "Readings for a resistor",
      body: () => (
        <>
          <P>A 10 Ω resistor, with an ammeter in series to read the current through it and a voltmeter across it to read the p.d. The question Georg Ohm asked was: if the p.d. is changed, how does the current change?</P>
          <P>Here the p.d. is changed by adding cells. Your readings are written into the table as you take them.</P>
          <OhmReadings />
        </>
      ),
    },
    {
      title: "Ohm’s law",
      body: () => (
        <>
          <P>What you found is Ohm’s law:</P>
          <F>The current through a metallic conductor is directly proportional to the potential difference across it, provided its temperature and other physical conditions stay constant.</F>
          <F says="V in volts, I in amperes, R in ohms. R is the constant of proportionality: the resistance.">V = IR, so I = V ÷ R and R = V ÷ I</F>
          <P>Directly proportional means that doubling the p.d. doubles the current, and that a graph of one against the other is a straight line through the origin. Plotted with p.d. up the side and current along the bottom, as the practical asks, your three readings give a line whose slope is V ÷ I: the resistance.</P>
          <VIGraph points={[{ amps: 0.142, volts: 1.42 }, { amps: 0.272, volts: 2.71 }, { amps: 0.39, volts: 3.9 }]} />
          <P>Three things to do with it. A 12 Ω resistor carries 0.5 A: the p.d. across it is V = IR = 0.5 × 12 = 6 V. A p.d. of 240 V is put across 60 Ω: the current is I = V ÷ R = 240 ÷ 60 = 4 A. A p.d. of 6 V drives 20 mA: change it to amperes first, 0.020 A, and R = V ÷ I = 6 ÷ 0.020 = 300 Ω.</P>
        </>
      ),
    },
    {
      title: "What does not obey it",
      body: () => (
        <>
          <P>The law has a condition: constant temperature. A metal’s resistance rises as it gets hotter. A resistor or a length of constantan wire that stays cool obeys the law, and is called an ohmic conductor.</P>
          <P>The filament of a lamp does not stay cool. As the current rises it goes from room temperature to white heat, and its resistance rises several times over. Each extra volt gives less and less extra current, and the graph bends. A filament lamp is non-ohmic. So are a semiconductor diode, a thermistor, and an electrolyte.</P>
          <VIGraph lamp points={[]} />
          <P>The bulb on this board is given a fixed 7 Ω, to keep the sums simple. A real torch bulb’s resistance when cold is far less than when lit.</P>
          <P>R = V ÷ I can still be used for a lamp: it gives the resistance at that moment, for that current. What fails is the proportion: the answer is different at every brightness.</P>
        </>
      ),
    },
    {
      title: "The practical",
      body: () => (
        <>
          <P>The Ohm’s law experiment is set in the WAEC and NECO practical papers, and it is one of the practicals here, at a bench you work yourself. It uses what you have just done, with three differences.</P>
          <Ul items={[
            "The p.d. is changed with a rheostat instead of by adding cells. A rheostat is a resistor whose resistance is changed by sliding a contact along it. In series with the circuit, it sets the current.",
            "The conductor is a measured length of constantan wire, and the meters have needles and scales that you read yourself, to half a division.",
            "You plot V against I, find the slope, which is the wire’s resistance, and go on to its resistivity.",
          ]} />
          <P>The precautions it asks for are ones you now know the reasons for: open the key when not taking a reading, so that the wire does not heat up and change its resistance; make the connections tight; check each meter for zero error before you start.</P>
          <Button kind="primary" icon="flask" label="Go to the science labs" style={{ alignSelf: "flex-start" }} onPress={() => router.push("/learn/labs" as never)} />
          <Small>The Ohm’s law bench is among the Physics labs.</Small>
        </>
      ),
    },
  ],
  energy: [
    {
      title: "Power",
      body: () => (
        <>
          <P>Power is how fast energy is transferred: the energy each second. It is measured in watts (W), and 1 W is 1 joule every second.</P>
          <P>In a circuit, each coulomb gives up V joules as it passes through a bulb (that is what p.d. means), and I coulombs pass every second (that is what current means). So the bulb is given V × I joules every second:</P>
          <F says="power = current × p.d. With V = IR this can also be written P = I²R or P = V² ÷ R.">P = IV</F>
          <Try start={boards.meteredBulb} tray={["wire", "cell"]} goal="Read the bulb’s power below the board. Then add a second cell in place of the wire below the first, and read it again."
            done={(b) => drivingCells(b).length === 2 && isLit(b, "bulb1")}
            readout={(b) => {
              const s = solve(b);
              const i = Math.abs(s.amps.ammeter1 ?? 0);
              const v = Math.abs(s.pd.voltmeter1 ?? 0);
              return (
                <InfoBox label="The bulb’s power">
                  <P>Power of the bulb: P = IV = {showAmps(i)} × {showVolts(v)} = <B>{(i * v).toFixed(2)} W</B> ({brightness(bulbAmps(b)).level === "out" ? "not lit" : "lit"})</P>
                </InfoBox>
              );
            }}
            after={<P>The p.d. across the bulb went up 1.9 times, from 1.39 V to 2.61 V, and so did the current. The power is their product, so it went up about 3.5 times, from 0.28 W to 0.97 W. That is P = V² ÷ R at work: power rises as the square of the voltage. It is why an appliance on too high a voltage burns out, and why lamps go so dim when the supply voltage drops only a little.</P>} />
        </>
      ),
    },
    {
      title: "Energy",
      body: () => (
        <>
          <P>Power is energy each second, so the energy used is the power multiplied by the time it is on for:</P>
          <F says="energy in joules (J), power in watts, time in seconds. Since P = IV, also E = IVt.">E = Pt</F>
          <P>A 60 W lamp on for 5 minutes: 5 minutes is 300 s, so E = 60 × 300 = 18 000 J. The time must be in seconds to get joules. Forgetting to change minutes to seconds is the commonest slip.</P>
          <P>A lamp takes 0.5 A from a 240 V supply for 30 s: E = IVt = 0.5 × 240 × 30 = 3600 J.</P>
          <P>In a heater, an iron, a kettle or the filament of a lamp, the energy becomes heat in the resistance. Written with the resistance it is E = I²Rt.</P>
        </>
      ),
    },
    {
      title: "The kilowatt-hour",
      body: () => (
        <>
          <P>The joule is far too small for a household. A 1000 W electric iron uses 1000 J every second, which is 3 600 000 J in an hour. So electricity is sold in a bigger unit of energy: the kilowatt-hour (kWh).</P>
          <F says="1 kWh is the energy used by a 1 kW appliance in 1 hour.">energy in kWh = power in kW × time in hours</F>
          <P>1 kWh = 1000 W × 3600 s = 3 600 000 J = 3.6 × 10⁶ J.</P>
          <P>This is the “unit” on a prepaid meter and on a bill. When a meter shows 46.0 units left, it will supply 46 kWh more.</P>
          <P>A 100 W television on for 5 hours: 100 W is 0.1 kW, so it uses 0.1 × 5 = 0.5 kWh. A 2000 W kettle on for 15 minutes: 2 kW × 0.25 h = 0.5 kWh, the same. A small appliance on for long can use as much as a big one on briefly.</P>
          <P>Do not confuse the two: the kilowatt is a unit of power; the kilowatt-hour is a unit of energy.</P>
        </>
      ),
    },
    {
      title: "A month’s bill",
      body: () => (
        <>
          <P>The company that supplies your area (people still say NEPA or PHCN) charges for each kilowatt-hour. The price of one kWh is the tariff.</P>
          <F>cost = units used (kWh) × tariff (₦ for each kWh)</F>
          <P>Below is a small flat. For each appliance, kWh a day = its power in kW × the hours it is on. Change the hours and the tariff to match a home you know. The ₦70 is a figure to practise with: the real tariff depends on the company and the band you are on, it changes, and a real bill adds VAT.</P>
          <BillCalculator />
          <P>Notice which appliances cost the most. It is not always the powerful ones: the iron is 1000 W but on for half an hour; the fans are only 75 W each but run for ten hours.</P>
          <P>If a bill gives meter readings instead, the units used are the present reading minus the previous one: a meter that went from 4520 kWh to 4680 kWh has supplied 160 kWh.</P>
        </>
      ),
    },
  ],
  safety: [
    {
      title: "What a fuse does",
      body: () => (
        <>
          <P>A current heats whatever it passes through. A current too large for a cable makes the cable hot enough to melt its insulation and start a fire. Something has to cut the current off first.</P>
          <P>A fuse is a short piece of thin wire that melts when the current through it rises above its rating. It is made to be the weakest point in the circuit. The small box in the top wire here is a 1 A fuse, and the bulb is working normally at 0.2 A.</P>
          <Try start={boards.fused} tray={["wire", "fuse"]} goal="Make a fault: choose Wire and tap the empty gap on the right, so that a wire lies straight across the bulb."
            done={(b) => b.some((p) => p.kind === "fuse" && p.blown)}
            after={(
              <>
                <P>That wire was a short circuit: a path of almost no resistance beside the bulb. The current jumped from 0.2 A to about 2.7 A, the fuse wire melted, and the circuit is dead. Nothing else was harmed.</P>
                <P>To put it right, first remove the fault (tap the wire across the bulb and take it off), then tap the fuse and fit a new one. A new fuse put in while the fault is still there melts at once.</P>
                <P>In houses the same thing happens when worn insulation lets two wires touch, or when too many appliances are run from one socket.</P>
              </>
            )} />
        </>
      ),
    },
    {
      title: "Choosing a fuse",
      body: () => (
        <>
          <P>A fuse must carry the appliance’s normal current without melting, and melt soon after the current goes above it. So work out the normal current and fit the next rating above it.</P>
          <F says="from P = IV. The usual plug fuses are 3 A, 5 A and 13 A.">I = P ÷ V</F>
          <P>A 1000 W iron on 240 V takes 1000 ÷ 240 = 4.2 A: fit a 5 A fuse. A 60 W lamp takes 0.25 A: a 3 A fuse. A 2000 W kettle takes 8.3 A: a 13 A fuse.</P>
          <P>Too small a fuse melts in normal use. Too large a fuse lets a dangerous current flow without melting. A blown fuse must never be replaced with thick wire, foil or a nail: the cable then becomes the weakest point, and it is the cable that burns.</P>
          <P>A circuit breaker does the same job with a switch that springs open (“trips”) when the current is too large. It works faster than a fuse and is reset instead of replaced, once the fault has been put right.</P>
        </>
      ),
    },
    {
      title: "Three wires and the plug",
      body: () => (
        <>
          <P>The mains reaches an appliance through three wires.</P>
          <Pairs pairs={[
            ["Live (brown)", "at a high voltage, about 230 V. This is the wire that gives a shock."],
            ["Neutral (blue)", "close to the voltage of the earth. It completes the circuit back to the supply."],
            ["Earth (green and yellow)", "joined to the ground and to the metal case of the appliance. It carries no current unless there is a fault."],
          ]} />
          <P>Older houses and older books have the old colours: live red, neutral black, earth green.</P>
          <PlugFigure />
          <P>In a three-pin plug with the cover off and the cable coming in at the bottom: earth goes to the top pin, neutral (blue) to the bottom left, live (brown) to the bottom right, through the fuse. The cable grip must clamp the outer covering of the cable, not the three wires.</P>
          <P>The fuse and the switch are always in the live wire. When the switch is off or the fuse has blown, the appliance is then cut off from the high voltage. A switch in the neutral wire would turn the appliance off and leave every part of it live.</P>
        </>
      ),
    },
    {
      title: "Earthing",
      body: () => (
        <>
          <P>An iron, a kettle, a cooker or a fridge has a metal case. Suppose a wire inside works loose and the live wire touches the case.</P>
          <EarthFigure />
          <P>Without an earth wire, the case is now at 230 V and nothing shows it. The next person to touch it completes a path from the case, through their body, to the ground, and gets a shock that can kill.</P>
          <P>With the case earthed, there is already a path from the case to the ground, and a much better one: the earth wire has almost no resistance. The moment the live wire touches the case, a very large current flows from live, through the case, down the earth wire. That current melts the fuse in the live wire, and the appliance is cut off from the supply before anyone touches it.</P>
          <P>So the two work together: the earth wire gives the fault current an easy path, and the fuse turns that current into a disconnection.</P>
          <P>Appliances with a plastic case and no metal that can be touched (phone chargers, many radios and televisions) are double insulated. They need no earth wire and have two-pin plugs.</P>
        </>
      ),
    },
    {
      title: "Safe habits",
      body: () => (
        <>
          <P>Each of these follows from the physics.</P>
          <Ul items={[
            "Never touch a switch, plug or appliance with wet hands. Dry skin has a high resistance; water lowers it greatly, so the same voltage drives a much larger current through the body.",
            "Do not run many appliances from one socket. They are in parallel, their currents add, and the cable to the socket carries the total.",
            "Replace a flex whose insulation is cracked or worn, and never push bare wires into a socket. Bare live and neutral wires that touch are a short circuit.",
            "Switch off and pull out the plug before changing a lamp or opening an appliance.",
            "Fit the right fuse. Never bridge a fuse with wire or foil.",
            "Keep away from a fallen power line, and do not touch a person who is touching one. Switch off at the mains first, or push them clear with something dry that does not conduct, such as a wooden stick.",
            "A generator is connected to a house only through a change-over switch, never by pushing its lead into a socket. Fed in through a socket, it also drives the supply wires outside, and can kill a person working on them.",
          ]} />
        </>
      ),
    },
  ],
};

const useSt = makeStyles((colors) => ({
  cellName: { color: colors.text, fontSize: 14.5, fontWeight: "600" },
  cellSub: { color: colors.muted, fontSize: 13 },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 8, minHeight: 40, paddingHorizontal: 8, fontSize: 15, color: colors.text,
    // The near-white field ground in light, as before; the scheme's field ground in dark.
    backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
  tariff: { flexDirection: "row", alignItems: "center", gap: 12 },
  billBox: { padding: 12, borderRadius: 12, backgroundColor: colors.infoBg, borderWidth: 1, borderColor: colors.infoBd, gap: 4 },
}));
