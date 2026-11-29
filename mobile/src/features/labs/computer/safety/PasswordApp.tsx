// Passwords on a phone (web/src/complabs/safety/PasswordApp.tsx): the
// password box with, when aided, the judgement as it is typed; the list to
// mark weak or strong; and the two-factor settings beside the phone that
// receives the code.
import { Text, TextInput, View } from "react-native";
import Svg, { Rect, Text as SvgText } from "react-native-svg";

import { Button, Chip } from "@/components/ui";
import { makeStyles, useColors, type Palette } from "@/lib/theme";
import { svgFont } from "../palette";
import { useLabText } from "../LabFrame";
import { GUESSES_PER_SECOND, judge, kindLabel, powerSaid, timeSaid, turnOn, type CharKind, type PieceKind, type PwState, type TwoFactor } from "./password";

const pieceLabel: Record<PieceKind, string> = { personal: "about you", word: "common word", year: "a year", run: "a run", repeat: "repeated", random: "random" };
const level = { "Very weak": 0, Weak: 1, Fair: 2, Strong: 3 } as const;
const levelColour = (c: Palette) => [c.danger, c.warn, c.goldInk, c.ok];

function MakePassword({ s, onChange, locked, aided }: { s: PwState; onChange: (n: PwState) => void; locked: boolean; aided: boolean }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const j = judge(s.typed, s.who, s.used);
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.label}>New password</Text>
      <TextInput value={s.typed} editable={!locked} onChangeText={(v) => onChange({ ...s, typed: v })} autoCapitalize="none" autoCorrect={false} spellCheck={false}
        selectionColor={colors.primary} accessibilityLabel="New password" style={st.input} testID="pw-input" />
      {aided && s.typed ? (
        <View style={{ gap: 10 }} accessibilityLabel="How strong it is" testID="pw-judgement">
          <View style={st.verdict}><Text style={st.verdictText} testID="pw-verdict">{j.verdict}</Text><Text style={t.muted}>{`${j.length} characters`}</Text></View>
          <View style={st.meter}><View style={{ width: `${25 + level[j.verdict] * 25}%`, height: "100%", borderRadius: 5, backgroundColor: levelColour(colors)[level[j.verdict]] }} /></View>
          <View style={st.wrap}>{(Object.keys(j.kinds) as CharKind[]).map((k) => <Text key={k} style={[st.kind, j.kinds[k] && st.kindOn]}>{kindLabel[k]}</Text>)}</View>
          <View style={st.wrap}>
            {j.pieces.map((p, i) => (
              <View key={i} style={[st.piece, p.kind !== "random" && st.pieceBad]}>
                <Text style={st.pieceText}>{p.text}</Text>
                <Text style={st.pieceKind}>{`${pieceLabel[p.kind]}: ${powerSaid(p.cost)}`}</Text>
              </View>
            ))}
          </View>
          <Text style={t.body}>{`If every character were random: ${j.pool}^${j.length} = ${powerSaid(j.randomGuesses)} guesses.`}</Text>
          <Text style={t.body}>{`As an attacker would try it: ${powerSaid(j.guesses)} guesses.`}</Text>
          <Text style={t.body} testID="pw-time">{`Time to crack: ${timeSaid(j.seconds)}, on average, at ${powerSaid(Math.log10(GUESSES_PER_SECOND))} guesses a second (a stolen password file).`}</Text>
          {j.problems.map((p) => <Text key={p} style={t.muted}>{`• ${p}`}</Text>)}
        </View>
      ) : null}
    </View>
  );
}

function Spot({ s, onChange, locked }: { s: PwState; onChange: (n: PwState) => void; locked: boolean }) {
  const st = useSt();
  return (
    <View style={{ gap: 8 }} accessibilityLabel="Passwords to judge">
      {s.list.map((p, i) => (
        <View key={p} style={st.spot}>
          <Text style={st.pieceText}>{p}</Text>
          <View style={st.wrap}>
            <Chip label="Weak" on={s.marks[p] === "weak"} onPress={locked ? undefined : () => onChange({ ...s, marks: { ...s.marks, [p]: "weak" } })} testID={`spot-${i}-weak`} />
            <Chip label="Strong" on={s.marks[p] === "strong"} onPress={locked ? undefined : () => onChange({ ...s, marks: { ...s.marks, [p]: "strong" } })} testID={`spot-${i}-strong`} />
          </View>
        </View>
      ))}
    </View>
  );
}

function TwoFactorSettings({ s, onChange, locked }: { s: PwState; onChange: (n: PwState) => void; locked: boolean }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const tf = s.tfa;
  const set = (next: TwoFactor) => { if (!locked) onChange({ ...s, tfa: next }); };
  return (
    <View style={{ gap: 10 }}>
      <Text style={t.micro}>School portal · Security</Text>
      <Text style={st.label}>Send codes by</Text>
      <View style={st.wrap}>
        {([["none", "Off"], ["app", "Authenticator app"], ["sms", "Text message"]] as const).map(([v, l]) => <Chip key={v} label={l} on={tf.method === v} onPress={() => set({ ...tf, method: v, said: "" })} testID={`tfa-${v}`} />)}
      </View>
      {/* The phone that gets the code, drawn as a phone is: a dark body
          and a lit screen, the same in either scheme. */}
      <Svg width={150} height={150} viewBox="0 0 150 150" accessibilityLabel={tf.method === "none" ? "The phone: nothing yet" : `The phone shows the code ${tf.code}`} style={{ alignSelf: "center" }}>
        <Rect x="4" y="4" width="142" height="142" rx="20" fill="#232a2f" />
        <Rect x="12" y="14" width="126" height="122" rx="6" fill="#0d1a24" />
        {tf.method !== "none" ? (
          <>
            <SvgText x="75" y="52" textAnchor="middle" fill="#9fb4c2" fontFamily={svgFont} fontSize={11} fontWeight="600">{tf.method === "app" ? "Authenticator" : "Message"}</SvgText>
            <SvgText x="75" y="70" textAnchor="middle" fill="#9fb4c2" fontFamily={svgFont} fontSize={11} fontWeight="600">School portal</SvgText>
            <SvgText x="75" y="104" textAnchor="middle" fill="#ffffff" fontFamily={svgFont} fontSize={24} fontWeight="700">{`${tf.code.slice(0, 3)} ${tf.code.slice(3)}`}</SvgText>
          </>
        ) : null}
      </Svg>
      <Text style={st.label}>Code from the phone</Text>
      <TextInput value={tf.entered} editable={!locked && !tf.on} keyboardType="number-pad" maxLength={6} onChangeText={(v) => set({ ...tf, entered: v.replace(/\D/g, "") })}
        selectionColor={colors.primary} accessibilityLabel="Code from the phone" style={st.input} testID="tfa-code" />
      <Button kind="primary" label="Turn on" disabled={locked || tf.on} onPress={() => set(turnOn(tf))} testID="tfa-on" />
      <Text style={t.muted} testID="tfa-said">{tf.on ? "Two-factor authentication: on." : tf.said}</Text>
    </View>
  );
}

export function PasswordBench({ s, onChange, locked, aided }: { s: PwState; onChange: (n: PwState) => void; locked: boolean; aided: boolean }) {
  if (s.mode === "spot") return <Spot s={s} onChange={onChange} locked={locked} />;
  if (s.mode === "tfa") return <TwoFactorSettings s={s} onChange={onChange} locked={locked} />;
  return <MakePassword s={s} onChange={onChange} locked={locked} aided={aided} />;
}

const useSt = makeStyles((colors) => ({
  label: { color: colors.text, fontSize: 15, fontWeight: "600" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 17, color: colors.text, backgroundColor: colors.input, fontFamily: "monospace" },
  verdict: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  verdictText: { color: colors.text, fontSize: 20, fontWeight: "800" },
  meter: { height: 10, borderRadius: 5, backgroundColor: colors.well, overflow: "hidden" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  kind: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: colors.border, color: colors.subtle, fontSize: 13.5, overflow: "hidden" },
  kindOn: { borderColor: colors.okBd, color: colors.okFg, backgroundColor: colors.okBg },
  piece: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  pieceBad: { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg },
  pieceText: { fontFamily: "monospace", fontSize: 16, color: colors.text },
  pieceKind: { fontSize: 11.5, color: colors.subtle },
  spot: { gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
}));
