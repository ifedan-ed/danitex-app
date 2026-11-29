// Text Editor on the phone (web/src/complabs/linux/EditorApp.tsx): a page
// to type on, Open for a text file in the home folder, and Save, which asks
// for a name and a folder the first time. It writes into the same file
// system as nano and echo.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { childrenOf, lookup, write } from "./fs";
import { Box, Btn, Field, kit, Options, type Look } from "./kit";
import { homeOf, type Machine } from "./machine";

export function EditorApp({ m, onChange, locked, look }: { m: Machine; onChange: (m: Machine) => void; locked: boolean; look: Look }) {
  const home = homeOf(m.user);
  const [doc, setDoc] = useState<{ path: string | null; text: string; saved: string }>({ path: null, text: "", saved: "" });
  const [asking, setAsking] = useState<"save" | "open" | null>(null);
  const [name, setName] = useState("Untitled Document 1.txt");
  const [folder, setFolder] = useState(`${home}/Documents`);
  const [err, setErr] = useState("");
  const title = doc.path ? doc.path.split("/").pop() : "Untitled Document 1";
  const save = (path: string) => {
    const w = write(m.fs, path, doc.text.endsWith("\n") || doc.text === "" ? doc.text : `${doc.text}\n`, false, m.user, m.now);
    if (!w.ok) { setErr(w.errno === "EACCES" ? "You do not have permission to save here." : "The file could not be saved."); return; }
    onChange({ ...m, fs: w.fs });
    setDoc({ path, text: doc.text, saved: doc.text });
    setAsking(null);
    setErr("");
  };
  const folders = ["Desktop", "Documents", "Downloads", "Music", "Pictures", "Videos"].map((f) => `${home}/${f}`);
  const textFiles = folders.flatMap((f) => {
    const d = lookup(m.fs, f);
    return d ? childrenOf(m.fs, d.id).filter((n) => n.kind === "file" && n.text !== undefined).map((n) => `${f}/${n.name}`) : [];
  });
  return (
    <View style={{ flex: 1, backgroundColor: look.bg }} accessibilityLabel="Text Editor">
      <View style={[st.bar, { borderColor: look.border }]}>
        <Btn small look={look} label="Open" disabled={locked} onPress={() => setAsking("open")} testID="editor-open" />
        <Text style={[st.title, { color: look.fg }]} numberOfLines={1}>{`${title}${doc.text !== doc.saved ? " •" : ""}`}</Text>
        <Btn small look={look} label="Save" disabled={locked} onPress={() => (doc.path ? save(doc.path) : setAsking("save"))} testID="editor-save" />
      </View>
      <TextInput multiline value={doc.text} editable={!locked} onChangeText={(v) => setDoc({ ...doc, text: v })} autoCorrect={false} spellCheck={false} textAlignVertical="top"
        style={[st.text, kit.mono, { backgroundColor: look.field, color: look.fg }]} accessibilityLabel={`Text of ${title}`} testID="editor-text" />
      {asking === "save" ? (
        <Box title="Save As" look={look}>
          <Field label="Name" look={look} value={name} onChangeText={setName} testID="editor-name" />
          <Options label="Folder" look={look} value={folder} onChange={setFolder} options={folders.map((f) => [f, f.split("/").pop() as string] as const)} />
          {err ? <Text style={kit.err} accessibilityRole="alert">{err}</Text> : null}
          <View style={kit.buttons}>
            <Btn look={look} label="Cancel" onPress={() => setAsking(null)} />
            <Btn look={look} kind="suggested" label="Save" testID="editor-save-ok" onPress={() => { if (name.trim()) save(`${folder}/${name.trim()}`); }} />
          </View>
        </Box>
      ) : null}
      {asking === "open" ? (
        <Box title="Open Files" look={look}>
          <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled>
            {textFiles.map((p) => (
              <Pressable key={p} accessibilityRole="button" style={st.file} onPress={() => { const t = lookup(m.fs, p)?.text ?? ""; setDoc({ path: p, text: t, saved: t }); setAsking(null); }}>
                <Text style={[kit.mono, { color: look.fg }]}>{p.replace(home, "~")}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={kit.buttons}><Btn look={look} label="Cancel" onPress={() => setAsking(null)} /></View>
        </Box>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 8, padding: 6, borderBottomWidth: 1 },
  title: { flex: 1, textAlign: "center", fontWeight: "700" },
  text: { flex: 1, padding: 10, fontSize: 15 },
  file: { minHeight: 36, justifyContent: "center", paddingHorizontal: 6 },
});
