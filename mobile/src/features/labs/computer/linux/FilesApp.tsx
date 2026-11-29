// Files on the phone (web/src/complabs/linux/FilesApp.tsx): the places as
// a row across the top, the path, the open folder's contents and the
// actions on what is selected. A tap selects, a second tap on the same
// item opens it, as a double-click does; Select Several stands for holding
// Ctrl. Where Files is (m.files) and the files themselves are the
// machine's, shared with the terminal; only the selection, the clipboard
// and the dialogs are kept here.
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { tap } from "@/components/ui";
import { accessName, accessOf, emptyTrash, newFolder, onUsb, openFolder, paste, rename, restoreItem, setAccess, showHidden, trash, trashList, type Access, type Act } from "./actions";
import { childrenOf, lookup, modeString, pathOf, sizeOf, type Node } from "./fs";
import { ItemIcon } from "./Icons";
import { ACCENT, Box, Btn, Field, kit, Options, Row, Toggle, type Look } from "./kit";
import { homeOf, type Machine } from "./machine";
import { byName, human } from "./shell";

type Dialog = { kind: "new"; text: string } | { kind: "rename"; id: number; text: string } | { kind: "props"; id: number } | { kind: "empty" } | null;

export function FilesApp({ m, onChange, locked, look }: { m: Machine; onChange: (m: Machine) => void; locked: boolean; look: Look }) {
  const home = homeOf(m.user);
  const [sel, setSel] = useState<readonly number[]>([]);
  const [many, setMany] = useState(false);
  const [clip, setClip] = useState<{ ids: readonly number[]; mode: "cut" | "copy" } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [said, setSaid] = useState("");
  const [inTrashView, setTrashView] = useState(false);
  const lastTap = useRef<{ id: number; at: number } | null>(null);
  const at = m.files.at;
  const here = lookup(m.fs, at);
  const items: Node[] = inTrashView ? trashList(m) : here && here.kind === "dir" ? childrenOf(m.fs, here.id).filter((n) => m.files.hidden || !n.name.startsWith(".")) : [];
  items.sort((a, b) => (a.kind === b.kind ? byName(a.name, b.name) : a.kind === "dir" ? -1 : 1));
  const chosen = items.filter((i) => sel.includes(i.id));
  const one = chosen.length === 1 ? chosen[0] : undefined;

  const apply = (r: Act, ok = "") => {
    if (!r.ok) { setSaid(r.why); return false; }
    onChange(r.m);
    setSaid(ok);
    return true;
  };
  const go = (path: string) => { if (locked) return; setTrashView(false); setSel([]); apply(openFolder(m, path)); };
  const openItem = (n: Node) => { if (!inTrashView && n.kind === "dir") go(pathOf(m.fs, n.id)); };
  // `at` is the touch's own time stamp, from the event.
  const press = (n: Node, now: number) => {
    if (locked) return;
    tap();
    // A second tap on the same item soon after the first opens it.
    if (!many && lastTap.current?.id === n.id && now - lastTap.current.at < 450) { lastTap.current = null; openItem(n); return; }
    lastTap.current = { id: n.id, at: now };
    if (many) setSel(sel.includes(n.id) ? sel.filter((x) => x !== n.id) : [...sel, n.id]);
    else setSel([n.id]);
  };
  const doPaste = () => { if (clip && !inTrashView && apply(paste(m, clip.ids, clip.mode, at)) && clip.mode === "cut") setClip(null); };
  const doTrash = () => { if (chosen.length && apply(trash(m, chosen.map((c) => c.id)), onUsb(at) ? "Deleted for good." : `${chosen.length === 1 ? `“${chosen[0]!.name}”` : `${chosen.length} items`} moved to the Trash.`)) setSel([]); };

  const places = [{ name: "Home", path: home }, ...["Desktop", "Documents", "Downloads", "Music", "Pictures", "Videos"].map((n) => ({ name: n, path: `${home}/${n}` }))];
  const usb = childrenOf(m.fs, lookup(m.fs, "/media/ada")?.id ?? -1);
  const crumbs = inTrashView ? "Trash" : at === home ? "Home" : at.startsWith(`${home}/`) ? `Home/${at.slice(home.length + 1)}` : at;

  return (
    <View style={{ flex: 1, backgroundColor: look.bg }} accessibilityLabel="Files">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[st.places, { backgroundColor: look.side, borderColor: look.border }]} contentContainerStyle={st.placesRow}>
        {places.map((p) => <Place key={p.path} label={p.name} on={!inTrashView && at === p.path} onPress={() => go(p.path)} look={look} />)}
        <Place label="Trash" on={inTrashView} onPress={() => { if (!locked) { setTrashView(true); setSel([]); setSaid(""); } }} look={look} />
        {usb.map((u) => <Place key={u.id} label={u.name} on={!inTrashView && at === `/media/ada/${u.name}`} onPress={() => go(`/media/ada/${u.name}`)} look={look} />)}
      </ScrollView>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={st.main} nestedScrollEnabled>
        <Text style={[st.path, { color: look.fg }]} testID="files-path">{crumbs}</Text>
        {!inTrashView ? (
          <View style={st.line}>
            <Text style={{ color: look.dim, fontSize: 13 }}>Show Hidden Files</Text>
            <Toggle on={m.files.hidden} label="Show Hidden Files" disabled={locked} onChange={(v) => onChange(showHidden(m, v))} testID="files-hidden" />
          </View>
        ) : null}
        <View style={st.tools} accessibilityLabel="File actions">
          {inTrashView ? (
            <>
              <Btn small look={look} label="Restore" disabled={locked || chosen.length === 0} testID="files-restore" onPress={() => {
                let x = m;
                for (const c of chosen) { const r = restoreItem(x, c.id); if (!r.ok) { setSaid(r.why); return; } x = r.m; }
                onChange(x); setSel([]); setSaid("Restored.");
              }} />
              <Btn small look={look} label="Empty" disabled={locked || items.length === 0} testID="files-empty" onPress={() => setDialog({ kind: "empty" })} />
            </>
          ) : (
            <>
              <Btn small look={look} label="New Folder" disabled={locked} testID="files-new" onPress={() => setDialog({ kind: "new", text: "Untitled Folder" })} />
              <Btn small look={look} label={many ? "Select One" : "Select Several"} disabled={locked} testID="files-many" onPress={() => { setMany(!many); setSel([]); }} />
              <Btn small look={look} label="Open" disabled={locked || !one || one.kind !== "dir"} testID="files-open" onPress={() => one && openItem(one)} />
              <Btn small look={look} label="Cut" disabled={locked || chosen.length === 0} testID="files-cut" onPress={() => setClip({ ids: chosen.map((c) => c.id), mode: "cut" })} />
              <Btn small look={look} label="Copy" disabled={locked || chosen.length === 0} testID="files-copy" onPress={() => setClip({ ids: chosen.map((c) => c.id), mode: "copy" })} />
              <Btn small look={look} label="Paste" disabled={locked || !clip} testID="files-paste" onPress={doPaste} />
              <Btn small look={look} label="Rename" disabled={locked || !one} testID="files-rename" onPress={() => one && setDialog({ kind: "rename", id: one.id, text: one.name })} />
              <Btn small look={look} label={onUsb(at) ? "Delete" : "Move to Trash"} disabled={locked || chosen.length === 0} testID="files-trash" onPress={doTrash} />
              <Btn small look={look} label="Properties" disabled={locked || !one} testID="files-props" onPress={() => one && setDialog({ kind: "props", id: one.id })} />
            </>
          )}
        </View>
        <View style={st.grid} accessibilityLabel={inTrashView ? "Trash" : `Contents of ${at}`}>
          {items.map((n) => (
            <Pressable key={n.id} onPress={(e) => press(n, e?.nativeEvent?.timestamp ?? 0)} disabled={locked} style={[st.item, sel.includes(n.id) && { backgroundColor: look.sel }, clip?.mode === "cut" && clip.ids.includes(n.id) && { opacity: 0.5 }]}
              accessibilityRole="button" accessibilityLabel={n.name} accessibilityState={{ selected: sel.includes(n.id) }} testID={`item-${n.name}`}>
              <ItemIcon dir={n.kind === "dir"} name={n.name} />
              <Text style={[st.name, { color: look.fg }]} numberOfLines={3}>{n.name}</Text>
            </Pressable>
          ))}
          {items.length === 0 ? <Text style={[st.empty, { color: look.dim }]}>{inTrashView ? "Trash is Empty" : "Folder is Empty"}</Text> : null}
        </View>
        <Text style={{ color: look.dim, fontSize: 13, minHeight: 18 }} testID="files-said">{said}</Text>
      </ScrollView>
      {dialog?.kind === "new" || dialog?.kind === "rename" ? (
        <Box title={dialog.kind === "new" ? "New Folder" : "Rename"} look={look} testID="files-name-box">
          <Field label={dialog.kind === "new" ? "Folder Name" : "Name"} look={look} value={dialog.text} onChangeText={(v) => setDialog({ ...dialog, text: v })} testID="files-name" autoFocus selectTextOnFocus />
          {said ? <Text style={kit.err} accessibilityRole="alert">{said}</Text> : null}
          <View style={kit.buttons}>
            <Btn look={look} label="Cancel" onPress={() => { setDialog(null); setSaid(""); }} />
            <Btn look={look} kind="suggested" label={dialog.kind === "new" ? "Create" : "Rename"} disabled={dialog.text.trim() === ""} testID="files-name-ok" onPress={() => {
              const r = dialog.kind === "new" ? newFolder(m, at, dialog.text) : rename(m, dialog.id, dialog.text);
              if (apply(r)) setDialog(null);
            }} />
          </View>
        </Box>
      ) : null}
      {dialog?.kind === "empty" ? (
        <Box title="Empty all items from Trash?" look={look}>
          <Text style={{ color: look.fg }}>All items in the Trash will be permanently deleted.</Text>
          <View style={kit.buttons}>
            <Btn look={look} label="Cancel" onPress={() => setDialog(null)} />
            <Btn look={look} kind="destructive" label="Empty Trash" testID="files-empty-ok" onPress={() => { onChange(emptyTrash(m)); setDialog(null); setSel([]); }} />
          </View>
        </Box>
      ) : null}
      {dialog?.kind === "props" && m.fs.items[dialog.id] ? <Properties m={m} n={m.fs.items[dialog.id] as Node} onChange={onChange} onClose={() => setDialog(null)} look={look} /> : null}
    </View>
  );
}

function Place({ label, on, onPress, look }: { label: string; on: boolean; onPress: () => void; look: Look }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={[st.place, on && { backgroundColor: look.sel, borderColor: ACCENT }]} accessibilityRole="button" accessibilityState={{ selected: on }} testID={`place-${label}`}>
      <Text style={{ color: look.fg, fontWeight: on ? "700" : "400" }}>{label}</Text>
    </Pressable>
  );
}

const who = ["owner", "group", "others"] as const;
const whoName = { owner: "Owner", group: "Group", others: "Others" };

// Properties: what it is and where, and its permissions in words.
function Properties({ m, n, onChange, onClose, look }: { m: Machine; n: Node; onChange: (m: Machine) => void; onClose: () => void; look: Look }) {
  const [tabAt, setTab] = useState<"basic" | "perm">("basic");
  const [err, setErr] = useState("");
  const mine = n.owner === m.user;
  return (
    <Box title={n.name} look={look} label={`${n.name} Properties`} testID="files-props-box">
      <Options label="View" look={look} value={tabAt} onChange={setTab} options={[["basic", "Basic"], ["perm", "Permissions"]]} testID="props-tab" />
      {tabAt === "basic" ? (
        <View style={{ gap: 1 }}>
          <Row label="Type" look={look}><Text style={{ color: look.dim }}>{n.kind === "dir" ? "Folder" : "File"}</Text></Row>
          {n.kind === "file" ? <Row label="Size" look={look}><Text style={{ color: look.dim }}>{sizeOf(n) < 1024 ? `${sizeOf(n)} bytes` : human(sizeOf(n)).replace(/([KMG])$/, " $1B")}</Text></Row> : null}
          <Row label="Parent Folder" look={look}><Text style={[kit.mono, { color: look.dim, flexShrink: 1 }]}>{pathOf(m.fs, n.parent ?? 0)}</Text></Row>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Row label="Owner" look={look}><Text style={{ color: look.dim }}>{mine ? "Me" : n.owner}</Text></Row>
          {n.kind === "dir" ? null : who.map((w) => (
            <Options key={w} label={`${whoName[w]} access`} look={look} value={accessOf(n, w)} disabled={!mine} testID={`perm-${w}`}
              options={(["rw", "r", "none"] as const).map((a) => [a, accessName[a]] as const)}
              onChange={(a: Access) => { const r = setAccess(m, n.id, w, a); if (r.ok) { onChange(r.m); setErr(""); } else setErr(r.why); }} />
          ))}
          <Text style={[kit.mono, { color: look.dim }]} testID="props-ls">{modeString(n)}</Text>
          {err ? <Text style={kit.err} accessibilityRole="alert">{err}</Text> : null}
        </View>
      )}
      <View style={kit.buttons}><Btn look={look} kind="suggested" label="Close" onPress={onClose} testID="props-close" /></View>
    </Box>
  );
}

const st = StyleSheet.create({
  places: { flexGrow: 0, borderBottomWidth: 1 },
  placesRow: { padding: 4, gap: 4 },
  place: { minHeight: 34, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "transparent", justifyContent: "center" },
  main: { padding: 10, gap: 8 },
  path: { fontWeight: "700", fontSize: 14 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 2 },
  item: { width: 80, alignItems: "center", gap: 3, paddingVertical: 6, paddingHorizontal: 2, borderRadius: 10 },
  name: { fontSize: 12, textAlign: "center" },
  empty: { width: "100%", textAlign: "center", paddingVertical: 24, fontWeight: "700" },
});
