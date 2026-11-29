// The screen before the typing drills (web/src/complabs/basics/FingerGuide.tsx):
// where the fingers rest (the home row and the bumps on F and J), which
// finger presses which key, how to sit, and a first try (F, then J). A
// learner sees it the first time they open Typing; after "Start typing"
// the drills come first, and this stays one button away.
//
// On a phone it has to be honest about one thing the website need not say:
// these are the positions for a real keyboard. Nobody rests eight fingers
// on a phone's glass. So the guide says so, teaches the positions for the
// computer room (or a Bluetooth keyboard joined to the phone), and lets
// the drills be typed however the keyboard in hand is typed on.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { Icon, type IconName } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { useMyId } from "@/features/labs/progress";
import { makeStyles, useColors } from "@/lib/theme";
import { Callout, Panel, useLabText } from "../LabFrame";
import { Keyboard, U, type KeyTint } from "./Keyboard";
import type { Key } from "./keys";
import { fingerOf, fingerOfKey, fingers, homeTry, pressHome, type Finger, type HomeTry } from "./typing";

// ------------------------------------------------------------------ remembered

// Whether this learner has gone on from the guide to the drills, kept on
// the phone under their id (as the labs' progress is, and under the name
// the website uses in the browser). Storage that fails only means the
// guide shows again next time.
const seenKey = (id: number) => `danitex.computer-labs.typing-guide.${id}`;
const seen = new Map<number, boolean>();
const listeners = new Set<() => void>();
const subscribe = (on: () => void) => { listeners.add(on); return () => { listeners.delete(on); }; };

/** Whether the guide has been seen, and how to mark it. Undefined only
 * for the moment the phone's storage takes to answer; while it is not yet
 * known who is signed in (no connection at the start), it is "not seen",
 * so the guide shows rather than nothing. */
export function useGuideSeen(): [boolean | undefined, () => void] {
  const id = useMyId();
  useEffect(() => {
    if (id === undefined || seen.has(id)) return;
    AsyncStorage.getItem(seenKey(id)).then((v) => v === "1", () => false).then((was) => {
      if (!seen.has(id)) seen.set(id, was);
      listeners.forEach((l) => l());
    });
  }, [id]);
  const value = useSyncExternalStore(subscribe, () => (id === undefined ? false : seen.get(id)));
  const mark = useCallback(() => {
    if (id === undefined) return;
    seen.set(id, true);
    listeners.forEach((l) => l());
    AsyncStorage.setItem(seenKey(id), "1").catch(() => { /* as above */ });
  }, [id]);
  return [value, mark];
}

// ------------------------------------------------------------------ the drawing

// One colour to a finger, the two hands mirrored: a key's fill and its edge.
// The same pastels in light and dark (the website's too), so what is drawn
// on them is in dark ink in both schemes (colors.paperInk).
const fingerTint: Record<Finger, KeyTint> = {
  "left little": { fill: "#f6d5dc", edge: "#d9879a" }, "left ring": { fill: "#fbe3c4", edge: "#dfa558" }, "left middle": { fill: "#f7efb9", edge: "#c9b23c" },
  "left index": { fill: "#d2efd5", edge: "#6fb878" }, "right index": { fill: "#cdeaf0", edge: "#5fb0c2" }, "right middle": { fill: "#d5def8", edge: "#7d93d8" },
  "right ring": { fill: "#e6d8f5", edge: "#a383cf" }, "right little": { fill: "#f3d6ee", edge: "#c97fbb" }, thumb: { fill: "#e3e7ea", edge: "#98a4ab" },
};
const said = (f: Finger) => (f === "thumb" ? "either thumb" : `the ${f} finger`);
const keyName = (c: string) => (c === " " ? "the space bar" : c === ";" ? "the semicolon (;)" : c.toUpperCase());

// The letters block: the digits down to the space bar, without the
// function keys above or the cursor keys and keypad beside it.
const letters = (k: Key) => k.y >= 1.5 && k.x < 15;
// The home row from A to ;.
const homeRow = (k: Key) => k.y === 3.5 && k.char !== undefined && k.char !== "'";

// The hands, drawn over the keyboard in key widths measured from the top
// left of the letters block: each fingertip on its home key, the thumbs on
// the space bar, the palms below the keys. The right hand is the left one
// mirrored about the middle of the letters.
const TIP_Y = 2.9;
const MID = 13.5;
const leftHand: readonly { finger: Finger; tip: [number, number]; base: [number, number]; w: number }[] = [
  { finger: "left little", tip: [2.25, TIP_Y], base: [2.45, 5.5], w: 0.34 },
  { finger: "left ring", tip: [3.25, TIP_Y], base: [3.3, 5.4], w: 0.38 },
  { finger: "left middle", tip: [4.25, TIP_Y], base: [4.2, 5.4], w: 0.4 },
  { finger: "left index", tip: [5.25, TIP_Y], base: [5.05, 5.5], w: 0.4 },
  { finger: "thumb", tip: [6.45, 4.6], base: [5.5, 5.9], w: 0.42 },
];
const mirror = (f: Finger): Finger => (f === "thumb" ? f : (f.replace("left", "right") as Finger));
const rightHand = leftHand.map((d) => ({ ...d, finger: mirror(d.finger), tip: [MID - d.tip[0], d.tip[1]] as [number, number], base: [MID - d.base[0], d.base[1]] as [number, number] }));

// The hands are drawn in skin colours, the subject itself, the same in
// either scheme; the fingertips are ringed in white to stand off the keys.
function Hand({ hand, palmX, on }: { hand: typeof leftHand; palmX: number; on: Finger | null }) {
  const line = (d: (typeof leftHand)[number]) => `M${d.base[0] * U} ${d.base[1] * U} L${d.tip[0] * U} ${d.tip[1] * U}`;
  return (
    <G>
      {/* The outline drawn wide first, the skin over it, the whole faded once so the overlaps do not darken. */}
      <G opacity={0.62}>
        <Rect x={palmX * U} y={5.25 * U} width={4.1 * U} height={1.75 * U} rx={0.8 * U} fill="#8a6a55" />
        {hand.map((d) => <Path key={d.finger} d={line(d)} stroke="#8a6a55" strokeWidth={d.w * U + 4} strokeLinecap="round" />)}
        <Rect x={palmX * U + 2} y={5.25 * U + 2} width={4.1 * U - 4} height={1.75 * U - 4} rx={0.8 * U} fill="#e8c4a6" />
        {hand.map((d) => <Path key={d.finger} d={line(d)} stroke="#e8c4a6" strokeWidth={d.w * U} strokeLinecap="round" />)}
      </G>
      {hand.map((d) => <Circle key={d.finger} cx={d.tip[0] * U} cy={d.tip[1] * U} r={(on === d.finger ? 0.16 : 0.1) * U} fill={fingerTint[d.finger].edge} stroke="#fff" strokeWidth={1.5} />)}
    </G>
  );
}

// The two keys with bumps, large.
function Bumps() {
  const colors = useColors();
  const ink = colors.paperInk;
  return (
    <Svg width={220} height={100} viewBox="0 0 260 120" accessibilityLabel="The F and J keys, each with a small raised bump near the bottom edge">
      {(["F", "J"] as const).map((c, i) => {
        const tint = fingerTint[i === 0 ? "left index" : "right index"];
        return (
          <G key={c} x={20 + i * 130} y={14}>
            <Rect width="90" height="90" rx="12" fill={tint.fill} stroke={tint.edge} strokeWidth={2} />
            {/* The letter as strokes, so that it is the same on every phone's font. */}
            <Path d={c === "F" ? "M36 24 v32 M36 24 h18 M36 39 h14" : "M52 24 v24 a9 9 0 0 1 -18 0"} stroke={ink} strokeWidth={5} strokeLinecap="round" fill="none" />
            <Path d="M33 74 h24" stroke={ink} strokeWidth={5} strokeLinecap="round" />
          </G>
        );
      })}
    </Svg>
  );
}

// ------------------------------------------------------------------ the guide

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  const st = useSt();
  return (
    <View style={st.step}>
      <View style={st.stepHead}>
        <View style={st.n}><Text style={st.nText}>{n}</Text></View>
        <Text style={st.stepTitle} accessibilityRole="header">{title}</Text>
      </View>
      {children}
    </View>
  );
}

export function FingerGuide({ onStart }: { onStart: () => void }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  // The finger picked in the legend (or by tapping a key): its keys stand out and the rest fade.
  const [on, setOn] = useState<Finger | null>(null);
  const [tapped, setTapped] = useState<Key | null>(null);
  const [hands, setHands] = useState(true);
  const tint = (k: Key): KeyTint | undefined => {
    const f = fingerOfKey(k);
    if (!f) return on ? { fill: colors.well, edge: colors.borderStrong, dim: true } : undefined;
    return { ...fingerTint[f], ink: colors.paperInk, dim: on !== null && on !== f };
  };
  const tappedFinger = tapped ? fingerOfKey(tapped) : undefined;
  const posture: readonly [IconName, string, string][] = [
    ["user", "Sit up straight", ", feet flat on the floor, the keyboard in front of you."],
    ["sliders", "Keep your wrists level", ", not resting on the desk, with your fingers gently curved."],
    ["eye", "Keep your eyes on the screen", ", not on your hands. Trust the bumps."],
  ];
  return (
    <Panel label="Before the drills" title="How to place your fingers">
      <Text style={t.muted}>Touch typing means typing without looking at the keys. Each finger has a home and a few keys of its own, so it always knows where to go. Learn where they are once, and speed follows.</Text>
      <Callout title="This is for a real keyboard">
        Fingers rest like this on a computer’s keyboard, or on a Bluetooth keyboard joined to this phone. On the phone’s own glass keyboard there is no home row to rest on: type the drills there with your thumbs, and learn these positions for the computer room.
      </Callout>
      <Button small icon="right" label="Skip to the drills" onPress={onStart} testID="guide-skip" style={{ alignSelf: "flex-start" }} />

      <Step n={1} title="The home row">
        <Text style={t.body}>Rest the four fingers of your left hand on A S D F and the four of your right hand on J K L ; (the semicolon). Both thumbs rest lightly on the space bar.</Text>
        <Text style={t.body}>Feel for the small bumps on F and J. Your two index fingers find them without looking, and the other fingers fall into place beside them. After every key, your fingers come back home.</Text>
        <View style={{ alignItems: "center" }}><Bumps /></View>
      </Step>

      <Step n={2} title="Which finger presses which key">
        <Text style={t.body}>Each colour is one finger. A finger takes its home key and the keys in the slanting column above and below it; the index fingers also take the column next to theirs, in the middle. Tap a colour, or any key, to pick out one finger. Slide the keyboard sideways to see the right hand.</Text>
        <View style={st.legend} accessibilityLabel="Fingers">
          {fingers.map(({ finger, home }) => (
            <Pressable key={finger} onPress={() => { tap(); setOn(on === finger ? null : finger); setTapped(null); }} testID={`finger-${finger.replace(" ", "-")}`}
              style={[st.legendItem, { borderColor: fingerTint[finger].edge }, on === finger && { backgroundColor: fingerTint[finger].fill }]}
              accessibilityRole="button" accessibilityState={{ selected: on === finger }}>
              <View style={[st.swatch, { backgroundColor: fingerTint[finger].edge }]} />
              <Text style={[st.legendText, on === finger && { color: colors.paperInk }]}>{finger === "thumb" ? "Thumbs" : finger[0]!.toUpperCase() + finger.slice(1)}</Text>
              <Text style={[st.legendHome, on === finger && { color: colors.paperInk }]}>{home === " " ? "space" : home.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
        <Keyboard label="The keyboard coloured by finger" only={letters} tint={tint} below={hands ? 2.1 : 0} onKey={(k) => { setTapped(k); setOn(fingerOfKey(k) ?? null); }}>
          {hands ? (
            <Svg width={15 * U} height={7.1 * U} style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
              <Hand hand={leftHand} palmX={1.85} on={on} />
              <Hand hand={rightHand} palmX={MID - 1.85 - 4.1} on={on} />
            </Svg>
          ) : null}
        </Keyboard>
        <Text style={t.body} accessibilityLiveRegion="polite" testID="guide-says">
          {tapped
            ? tappedFinger ? `${tapped.name === "Space bar" ? "The space bar" : tapped.name} is pressed with ${said(tappedFinger)}.` : `${tapped.name}: no finger of its own; reach for it when you need it.`
            : on ? (on === "thumb" ? "The thumbs press the space bar." : `The ${on} finger rests on ${keyName(fingers.find((x) => x.finger === on)!.home)}.`)
              : "Pick a finger or a key."}
        </Text>
        <View style={st.switch}>
          <Text style={t.body}>Show the hands</Text>
          <Switch value={hands} onValueChange={setHands} trackColor={{ true: colors.primary }} accessibilityLabel="Show the hands" />
        </View>
      </Step>

      <Step n={3} title="Sit well">
        {posture.map(([icon, strong, rest]) => (
          <View key={strong} style={st.posture}>
            <Icon name={icon} size={20} color={colors.primary} />
            <Text style={[t.body, { flex: 1 }]}><Text style={{ fontWeight: "700" }}>{strong}</Text>{rest}</Text>
          </View>
        ))}
      </Step>

      <Step n={4} title="Try it"><HomeTryBox /></Step>

      <Button kind="primary" icon="right" label="Start typing" onPress={onStart} testID="guide-start" />
    </Panel>
  );
}

// F and then J, typed on whatever keyboard is in hand (the box takes each
// key as it arrives, so the phone's keyboard and a Bluetooth one both
// work) or tapped on the drawn home row.
function HomeTryBox() {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [try_, setTry] = useState<HomeTry>(homeTry);
  const press = (c: string) => setTry((x) => pressHome(x, c));
  const last = try_.last;
  const wrongFinger = last && !last.right ? fingerOf(last.char) : undefined;
  const wantFinger = try_.want === "f" ? "left index" : "right index";
  const want = try_.want;
  return (
    <View style={{ gap: 10 }}>
      <Text style={t.body}>At a real keyboard, put all eight fingers on the home row. Then, without looking down, press F and then J.</Text>
      <Keyboard label="The home row" only={homeRow}
        // The key wanted next is lit; the keys already pressed stay green.
        lit={(k) => want !== null && k.char === want}
        tint={(k) => ((k.char === "f" && want !== "f") || (k.char === "j" && want === null) ? { fill: colors.okBg, edge: colors.ok } : undefined)}
        wrong={last && !last.right ? last.char.toUpperCase() : undefined}
        onKey={want === null ? undefined : (k) => { if (k.char) press(k.char); }} />
      {want !== null ? (
        <TextInput value="" onChangeText={(v) => { const c = v.slice(-1); if (c) press(c); }} placeholder={`Tap here, then press ${want.toUpperCase()}`} placeholderTextColor={colors.subtle} selectionColor={colors.primary}
          autoCapitalize="none" autoCorrect={false} spellCheck={false} style={st.tryBox} accessibilityLabel={`Press ${want.toUpperCase()} here`} testID="home-try" />
      ) : null}
      {want === null ? (
        <Callout tone="success" title="F, then J: your hands are home.">
          <Text style={st.calloutText}>Every drill starts from here. When a finger has reached for a key, it comes back to this row.</Text>
          <Button small icon="reset" label="Try again" onPress={() => setTry(homeTry)} style={{ alignSelf: "flex-start" }} />
        </Callout>
      ) : (
        <Text style={[t.body, last && !last.right ? { color: colors.dangerFg } : last ? { color: colors.okFg } : null]} accessibilityLiveRegion="polite" testID="home-try-says">
          {last === null ? "Press F with your left index finger: it is on the key with the bump." : null}
          {last?.right ? "Right: F, with your left index finger. Now J with your right index finger." : null}
          {last && !last.right ? `That was ${keyName(last.char)}${wrongFinger ? `, the key for ${said(wrongFinger)}` : ""}. Feel for the bump and press ${want.toUpperCase()} with your ${wantFinger} finger.` : null}
        </Text>
      )}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  step: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  stepHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  n: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  nText: { color: colors.primaryFg, fontWeight: "800", fontSize: 14 },
  stepTitle: { color: colors.text, fontSize: 16.5, fontWeight: "800" },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 10, borderRadius: 20, borderWidth: 1.5, backgroundColor: colors.card },
  swatch: { width: 12, height: 12, borderRadius: 6 },
  legendText: { color: colors.text, fontSize: 13.5, fontWeight: "600" },
  legendHome: { color: colors.subtle, fontSize: 12.5, fontWeight: "700" },
  switch: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  posture: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  tryBox: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 15, color: colors.text, backgroundColor: colors.input },
  calloutText: { color: colors.okFg, fontSize: 14.5, lineHeight: 20 },
}));
