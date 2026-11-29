// The terminal on the phone (web/src/complabs/linux/TerminalApp.tsx): the
// screen of lines, the prompt and the line being typed. A phone's keyboard
// has no Tab, arrows or Ctrl, so those are a row of keys under the line
// being typed;
// its own return key runs the line. While sudo or passwd ask for a
// password the box hides what is typed, as a terminal shows nothing.
// nano and man take the whole window while they are open.
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { tap } from "@/components/ui";
import { TERM_BG } from "./kit";
import type { Line, Machine } from "./machine";
import { manPages } from "./manuals";
import { askingPrompt, complete, echoes, interrupt, manClose, nanoExit, nanoSave, nanoType, promptOf, submit } from "./shell";

export function TerminalApp({ m, onChange, locked }: { m: Machine; onChange: (m: Machine) => void; locked: boolean }) {
  const [typed, setTyped] = useState("");
  // Where Up has walked back to in the history (null: the line being typed).
  const [back, setBack] = useState<number | null>(null);
  const scroll = useRef<ScrollView>(null);
  const sh = m.sh;
  useEffect(() => { scroll.current?.scrollToEnd?.({ animated: false }); }, [sh.screen.length, sh.asking]);

  if (sh.nano) return <Nano m={m} onChange={onChange} locked={locked} />;
  if (sh.man) return <Man page={sh.man.page} onQuit={() => onChange(manClose(m))} />;

  const run = () => { onChange(submit(m, typed)); setTyped(""); setBack(null); };
  const tab = () => { if (sh.asking) return; const c = complete(m, typed); setTyped(c.input); if (c.m !== m) onChange(c.m); };
  const up = () => { const h = sh.history; if (!h.length) return; const at = Math.max(0, (back ?? h.length) - 1); setBack(at); setTyped(h[at] as string); };
  const hidden = !echoes(sh.asking);
  const prompt = sh.asking ? askingPrompt(sh.asking, m) : promptOf(m);

  return (
    <View style={st.term} accessibilityLabel="Terminal screen">
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={st.lines} nestedScrollEnabled keyboardShouldPersistTaps="handled" testID="term-lines">
        {sh.screen.map((l, i) => <LineView key={i} l={l} />)}
        <View style={st.now}>
          <Prompted text={prompt} />
          <TextInput value={typed} onChangeText={(v) => { setTyped(v); setBack(null); }} onSubmitEditing={run} blurOnSubmit={false} editable={!locked}
            secureTextEntry={hidden} autoCapitalize="none" autoCorrect={false} spellCheck={false} returnKeyType="go" style={st.input}
            accessibilityLabel={hidden ? "Password" : "Command"} testID="term-input" />
        </View>
        {/* The keys follow the line being typed, inside the scrolling lines,
            not at the foot of the window: with the phone's keyboard up the
            foot of the window was under it (the EAS walk on Android and
            iPhone, 2026-11-26), so Tab and Enter could not be reached, and
            a tap meant for Enter typed a letter. The screen brings the
            typed-in line and the space just below it into view above the
            keyboard (Screen's useFieldInView), which is where these are. */}
        <View style={st.keys} accessibilityLabel="Terminal keys">
          <Key label="Tab" onPress={tab} disabled={locked || !!sh.asking} />
          <Key label="↑" onPress={up} disabled={locked} accessibilityLabel="Up arrow" />
          <Key label="Ctrl+C" onPress={() => { onChange(interrupt(m, typed)); setTyped(""); setBack(null); }} disabled={locked} />
          <Key label="Enter" onPress={run} disabled={locked} />
        </View>
      </ScrollView>
    </View>
  );
}

function Key({ label, onPress, disabled, accessibilityLabel }: { label: string; onPress: () => void; disabled?: boolean; accessibilityLabel?: string }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} style={[st.key, disabled && { opacity: 0.5 }]} accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label} testID={`term-key-${label}`}>
      <Text style={st.keyText}>{label}</Text>
    </Pressable>
  );
}

function LineView({ l }: { l: Line }) {
  if (l.kind === "note") return <Text style={st.note}>{l.text}</Text>;
  if (l.spans) return <Text style={st.line}>{l.spans.map((s, j) => <Text key={j} style={s.kind ? st.dir : undefined}>{s.text}</Text>)}</Text>;
  if (l.kind === "in") return <Prompted text={l.text} />;
  return <Text style={st.line}>{l.text}</Text>;
}

// The prompt in Ubuntu's colours: who@where in green, the folder in blue.
function Prompted({ text }: { text: string }) {
  const m = /^([^@\s]+@[^:\s]+):([^$]*)\$ ([\s\S]*)$/.exec(text);
  if (!m) return <Text style={st.line}>{text}</Text>;
  return <Text style={st.line}><Text style={st.user}>{m[1]}</Text>:<Text style={st.dir}>{m[2]}</Text>{`$ ${m[3]}`}</Text>;
}

// nano: the text, the file's name at the top, its messages and its keys at
// the foot. Write Out saves; Exit asks first when there are changes.
function Nano({ m, onChange, locked }: { m: Machine; onChange: (m: Machine) => void; locked: boolean }) {
  const n = m.sh.nano!;
  const name = n.path.split("/").pop();
  const modified = n.text !== n.saved && n.saved !== `${n.text}\n`;
  return (
    <View style={st.term} accessibilityLabel="nano">
      <View style={st.bar}><Text style={st.barText}>GNU nano 7.2</Text><Text style={st.barText}>{`${name}${modified ? " *" : ""}`}</Text></View>
      <TextInput multiline value={n.text} onChangeText={(v) => onChange(nanoType(m, v))} editable={!locked && !n.asking} autoCapitalize="none" autoCorrect={false} spellCheck={false}
        style={[st.input, st.nano]} accessibilityLabel={`Editing ${name}`} testID="nano-text" textAlignVertical="top" />
      {n.asking ? (
        <View style={st.foot} accessibilityLabel="Save modified buffer?">
          <Text style={st.inverse}>Save modified buffer?</Text>
          <Key label="Y Yes" onPress={() => onChange(nanoExit(m, "yes"))} />
          <Key label="N No" onPress={() => onChange(nanoExit(m, "no"))} />
          <Key label="^C Cancel" onPress={() => onChange(nanoExit(m, "cancel"))} />
        </View>
      ) : (
        <>
          <Text style={[st.line, { textAlign: "center" }]} testID="nano-said">{n.said}</Text>
          <View style={st.foot}>
            <Key label="^O Write Out" onPress={() => onChange(nanoSave(m))} disabled={locked} />
            <Key label="^X Exit" onPress={() => onChange(nanoExit(m))} disabled={locked} />
          </View>
        </>
      )}
    </View>
  );
}

// man: the page in a pager; q leaves it.
function Man({ page, onQuit }: { page: string; onQuit: () => void }) {
  return (
    <View style={st.term} accessibilityLabel={`Manual page ${page}`}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={st.lines} nestedScrollEnabled><Text style={st.line}>{manPages[page]}</Text></ScrollView>
      <View style={st.bar}><Text style={st.barText}>{`Manual page ${page}(1) (press q to quit)`}</Text><Key label="q" onPress={onQuit} /></View>
    </View>
  );
}

const mono = { fontFamily: "monospace", fontSize: 13.5, lineHeight: 19 };
const st = StyleSheet.create({
  term: { flex: 1, backgroundColor: TERM_BG },
  lines: { padding: 8 },
  line: { ...mono, color: "#f6f5f4" },
  user: { color: "#8ae234", fontWeight: "700" },
  dir: { color: "#729fcf", fontWeight: "700" },
  note: { marginVertical: 3, paddingLeft: 8, borderLeftWidth: 3, borderLeftColor: "#f6d32d", color: "#f9f06b", fontSize: 13.5, lineHeight: 19 },
  now: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  input: { ...mono, flexGrow: 1, minWidth: 80, padding: 0, color: "#f6f5f4" },
  keys: { flexDirection: "row", gap: 6, paddingVertical: 6, marginTop: 6 },
  key: { minHeight: 36, minWidth: 48, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: "#5e2750", backgroundColor: "#3d0f30", alignItems: "center", justifyContent: "center" },
  keyText: { ...mono, color: "#f6f5f4" },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 8, backgroundColor: "#f6f5f4" },
  barText: { ...mono, color: TERM_BG },
  nano: { flex: 1, padding: 8 },
  foot: { flexDirection: "row", flexWrap: "wrap", gap: 6, padding: 6, alignItems: "center" },
  inverse: { ...mono, color: TERM_BG, backgroundColor: "#f6f5f4", paddingHorizontal: 3 },
});
