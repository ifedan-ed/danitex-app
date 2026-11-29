// A file manager for a finger (web/src/complabs/files/FileManager.tsx):
// places on the left, the open folder's contents on the right, a toolbar
// above with the same tools (Up, New folder, Open, Cut, Copy, Paste,
// Rename, Delete; Restore and Empty in the Recycle Bin). What a mouse does
// is done by touch: a tap selects, a tap on what is already selected opens
// it (the double-click), and pressing and holding adds to the selection
// (the Ctrl-click). It owns only what is selected and on the clipboard: the
// file system and the open folder are the task's. A question before
// something cannot be undone is asked in the window itself, since a
// phone's alert cannot be shown in the web build.
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { palettes, SchemeProvider } from "@/lib/theme";
import { DriveIcon, FileIcon } from "./FileIcon";
import { childrenOf, createFolder, emptyBin, freeName, HOME, onUsb, pathOf, rename, sizeOf, typeOf, USB, type Done, type FS, type Item } from "./fs";
import { pasteAll, removeAll, restoreAll, what, type Clip } from "./manager";
import type { World } from "./tasks";

// The file manager is a pretend program: it keeps a real program's light
// look in both schemes, so it is drawn in the light palette and its sheet
// stays module-level (its literals are that program's own light greys).
const colors = palettes.light;

/** The window, light in both schemes: the app's buttons inside it (a
 * question before deleting) are drawn light too, as part of the program. */
export function FileManager(props: { world: World; onChange: (w: World) => void }) {
  return <SchemeProvider scheme="light"><FileWindow {...props} /></SchemeProvider>;
}

function FileWindow({ world, onChange }: { world: World; onChange: (w: World) => void }) {
  const { fs, cwd } = world;
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [clip, setClip] = useState<Clip | null>(null);
  // The name being typed, and (until the learner types or moves the
  // cursor) the part of it selected, ready to be typed over.
  const [renaming, setRenaming] = useState<{ id: number; text: string; select?: { start: number; end: number } } | null>(null);
  const [said, setSaid] = useState("Tap to select, tap again to open. Press and hold to select more than one.");
  const [confirm, setConfirm] = useState<"empty" | "usb-delete" | null>(null);

  const inBin = cwd === null;
  const items: Item[] = inBin ? fs.bin.map((b) => b.item) : childrenOf(fs, cwd);
  const chosen = items.filter((i) => selected.has(i.id));
  const one = chosen.length === 1 ? chosen[0] : undefined;
  const here = inBin ? undefined : fs.items[cwd];
  const atTop = inBin || !here || here.parent === null;

  const go = (to: number | null) => { onChange({ fs, cwd: to }); setSelected(new Set()); setRenaming(null); setConfirm(null); setSaid(""); };
  const apply = (done: Done, say: string): boolean => {
    if (!done.ok) { setSaid(done.why); return false; }
    onChange({ fs: done.fs, cwd });
    setSaid(say);
    return true;
  };

  const open = (item: Item | undefined) => {
    if (!item || inBin) return;
    if (item.kind === "folder") go(item.id);
    else setSaid(`${item.name} is a ${typeOf(item).toLowerCase()}. On a real computer it would now open in its program; this lab is about managing files.`);
  };
  const up = () => { if (here && here.parent !== null) go(here.parent); };
  const newFolder = () => {
    if (inBin || cwd === null) return;
    const name = freeName(fs, cwd, "New folder");
    const made = createFolder(fs, cwd, name);
    if (!apply(made, "A new folder: type its name and press Done.") || !made.ok) return;
    setSelected(new Set([made.id as number]));
    beginRename({ id: made.id as number, text: name });
  };
  // The name is committed when the field loses the keyboard; Done on the
  // keyboard blurs it (blurOnSubmit), so the two never commit twice.
  const beginRename = (r: { id: number; text: string }) => setRenaming({ ...r, select: nameSelection(r.text, fs.items[r.id]?.kind === "folder") });
  const startRename = () => { if (one && !inBin) beginRename({ id: one.id, text: one.name }); };
  const commitRename = () => {
    if (!renaming) return;
    const item = fs.items[renaming.id];
    setRenaming(null);
    if (!item || renaming.text.trim() === item.name) return;
    apply(rename(fs, renaming.id, renaming.text), `Renamed to ${renaming.text.trim()}.`);
  };
  const take = (mode: Clip["mode"]) => {
    if (chosen.length === 0 || inBin) return;
    setClip({ ids: chosen.map((c) => c.id), mode });
    const w = what(chosen.map((c) => c.name));
    setSaid(mode === "cut" ? `${w} cut. Open the folder it should go to and press Paste.` : `${w} copied. Open the folder the copy should go in and press Paste.`);
  };
  const paste = () => {
    if (!clip || inBin || cwd === null) return;
    const r = pasteAll(fs, clip, cwd);
    onChange({ fs: r.fs, cwd });
    if (r.why) { setSaid(r.why); return; }
    setSaid(`${r.count === 1 ? "1 item" : `${r.count} items`} ${clip.mode === "cut" ? "moved" : "copied"} here.`);
    if (clip.mode === "cut") setClip(null);
  };
  const removeChosen = () => {
    const r = removeAll(fs, chosen.map((c) => c.id));
    onChange({ fs: r.fs, cwd });
    setSelected(new Set());
    if (r.why) { setSaid(r.why); return; }
    const w = what(chosen.map((c) => c.name));
    setSaid(cwd !== null && onUsb(fs, cwd) ? `${w} deleted for good: a USB drive has no Recycle Bin.` : `${w} moved to the Recycle Bin.`);
  };
  const del = () => {
    if (chosen.length === 0 || inBin || cwd === null) return;
    if (onUsb(fs, cwd)) setConfirm("usb-delete");
    else removeChosen();
  };
  const putBack = () => {
    if (!inBin || chosen.length === 0) return;
    const r = restoreAll(fs, chosen.map((c) => c.id));
    onChange({ fs: r.fs, cwd });
    setSelected(new Set());
    if (r.why) { setSaid(r.why); return; }
    setSaid(`${what(chosen.map((c) => c.name))} restored to where ${chosen.length === 1 ? "it was" : "they were"} deleted from.`);
  };

  const press = (item: Item) => {
    if (renaming) return;
    tap();
    // A tap on what is already the one selected opens it: the phone's double-click.
    if (one?.id === item.id && !inBin) { open(item); return; }
    setSelected(new Set([item.id]));
  };
  const hold = (item: Item) => {
    tap();
    const next = new Set(selected);
    if (next.has(item.id)) next.delete(item.id); else next.add(item.id);
    setSelected(next);
  };

  const address = inBin ? "Recycle Bin" : pathOf(fs, cwd);
  const current = (id: number | null) => (id === null ? inBin
    : id === USB ? cwd !== null && onUsb(fs, cwd)
      : cwd !== null && isUnder(fs, cwd, id));
  const place = (id: number | null, label: string, icon: React.ReactNode, count?: number) => (
    <Pressable key={label} onPress={() => { tap(); go(id); }} style={[st.place, current(id) && st.placeOn]} accessibilityRole="button"
      accessibilityState={{ selected: current(id) }} accessibilityLabel={label} testID={`place-${label}`}>
      <View style={st.placeIcon}>{icon}</View>
      <Text style={[st.placeText, current(id) && { color: colors.primary }]} numberOfLines={2}>{label}</Text>
      {count ? <Text style={st.count}>{count}</Text> : null}
    </Pressable>
  );
  const tool = (label: string, icon: IconName, onPress: () => void, disabled?: boolean) => (
    <Pressable key={label} onPress={() => { tap(); onPress(); }} disabled={disabled} style={[st.tool, disabled && { opacity: 0.4 }]}
      accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} accessibilityLabel={label} testID={`tool-${label}`}>
      <Icon name={icon} size={16} color={colors.text} /><Text style={st.toolText}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={st.fm} accessibilityLabel="File manager">
      <View style={st.title}><View style={st.dots}>{[0, 1, 2].map((i) => <View key={i} style={st.dot} />)}</View><Text style={st.titleText}>File Explorer</Text></View>
      <View style={st.tools} accessibilityLabel="File tools">
        {tool("Up", "up", up, atTop)}
        {inBin ? (
          <>
            {tool("Restore", "reset", putBack, chosen.length === 0)}
            {tool("Empty Recycle Bin", "trash", () => setConfirm("empty"), fs.bin.length === 0)}
          </>
        ) : (
          <>
            {tool("New folder", "folder", () => newFolder())}
            {tool("Open", "external", () => open(one), !one)}
            {tool("Cut", "x", () => take("cut"), chosen.length === 0)}
            {tool("Copy", "copy", () => take("copy"), chosen.length === 0)}
            {tool("Paste", "clipboard", paste, !clip)}
            {tool("Rename", "edit", () => startRename(), !one)}
            {tool("Delete", "trash", del, chosen.length === 0)}
          </>
        )}
      </View>
      <View style={st.address}><Text style={st.addressLabel}>Address</Text><Text style={st.addressText} accessibilityLabel={`Address ${address}`} selectable>{address}</Text></View>
      {confirm ? (
        <View style={st.confirm} accessibilityRole="alert">
          <Text style={st.confirmTitle}>{confirm === "empty" ? "Empty the Recycle Bin?" : "Delete permanently?"}</Text>
          <Text style={st.confirmText}>{confirm === "empty"
            ? `${fs.bin.length === 1 ? "The 1 item in it" : `All ${fs.bin.length} items in it`} will be deleted permanently. This cannot be undone.`
            : "Files deleted from a USB drive do not go to the Recycle Bin. This cannot be undone."}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button small label="Cancel" onPress={() => setConfirm(null)} />
            <Button small kind="danger" label={confirm === "empty" ? "Empty Recycle Bin" : "Delete"} testID="confirm-yes" onPress={() => {
              if (confirm === "empty") { onChange({ fs: emptyBin(fs), cwd }); setSelected(new Set()); setSaid("The Recycle Bin has been emptied."); }
              else removeChosen();
              setConfirm(null);
            }} />
          </View>
        </View>
      ) : null}
      <View style={st.body}>
        <View style={st.places} accessibilityLabel="Places">
          {childrenOf(fs, HOME).map((x) => place(x.id, x.name, <FileIcon item={x} size={22} />))}
          {place(USB, "USB Drive (E:)", <DriveIcon kind="usb" size={22} />)}
          {place(null, "Recycle Bin", <DriveIcon kind="bin" size={22} />, fs.bin.length)}
        </View>
        <View style={st.list} accessibilityLabel={inBin ? "Recycle Bin" : `Contents of ${here?.id === USB ? "USB Drive (E:)" : here?.name ?? ""}`}>
          {items.map((item) => {
            const on = selected.has(item.id);
            const cut = clip?.mode === "cut" && clip.ids.includes(item.id);
            return (
              <Pressable key={item.id} onPress={() => press(item)} onLongPress={() => hold(item)} delayLongPress={350}
                style={[st.item, on && st.itemOn, cut && { opacity: 0.5 }]} accessibilityRole="button" accessibilityState={{ selected: on }}
                accessibilityLabel={item.name} testID={`item-${item.name}`}>
                <FileIcon item={item} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  {renaming?.id === item.id ? (
                    <TextInput value={renaming.text} autoFocus selectTextOnFocus={item.kind === "folder"} selection={renaming.select}
                      onSelectionChange={(e) => {
                        const sel = e.nativeEvent.selection;
                        if (renaming.select && (sel.start !== renaming.select.start || sel.end !== renaming.select.end)) setRenaming({ id: item.id, text: renaming.text });
                      }}
                      onChangeText={(text) => setRenaming({ id: item.id, text })} blurOnSubmit onBlur={commitRename}
                      returnKeyType="done" autoCapitalize="none" autoCorrect={false} style={st.rename} accessibilityLabel="Name"
                      testID="rename-field" />
                  ) : <Text style={st.name} numberOfLines={2}>{item.name}</Text>}
                  <Text style={st.meta} numberOfLines={1}>{[typeOf(item), sizeOf(item.kb)].filter(Boolean).join(" · ")}</Text>
                </View>
              </Pressable>
            );
          })}
          {items.length === 0 ? <Text style={st.empty}>{inBin ? "The Recycle Bin is empty." : "This folder is empty."}</Text> : null}
        </View>
      </View>
      <View style={st.status}>
        <Text style={st.statusText}>{`${items.length === 1 ? "1 item" : `${items.length} items`}${chosen.length > 0 ? ` · ${chosen.length} selected` : ""}`}</Text>
        {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
      </View>
    </View>
  );
}

function isUnder(fs: FS, id: number, folder: number): boolean {
  for (let at: Item | undefined = fs.items[id]; at; at = at.parent === null ? undefined : fs.items[at.parent]) {
    if (at.id === folder) return true;
  }
  return false;
}

/** What the name box selects as it opens, as Windows does: a folder's
 * whole name, a file's name up to its extension. A new folder's "New
 * folder" was not selected, so typing gave "New folderHomework" (iPhone
 * test, 2026-11-21). Pure. */
export function nameSelection(name: string, folder: boolean): { start: number; end: number } {
  const dot = folder ? -1 : name.lastIndexOf(".");
  return { start: 0, end: dot > 0 ? dot : name.length };
}

const st = StyleSheet.create({
  fm: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, overflow: "hidden", backgroundColor: colors.card },
  title: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.pressed },
  dots: { flexDirection: "row", gap: 5 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.borderStrong },
  titleText: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 4, padding: 6, backgroundColor: colors.well, borderBottomWidth: 1, borderBottomColor: colors.border },
  tool: { flexDirection: "row", alignItems: "center", gap: 4, height: 38, paddingHorizontal: 8, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  toolText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  placeIcon: { width: 22, alignItems: "center" },
  address: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  addressLabel: { color: colors.subtle, fontSize: 11, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  addressText: { flex: 1, color: colors.text, fontSize: 13, fontFamily: "monospace" },
  confirm: { margin: 8, padding: 12, gap: 8, borderRadius: 12, backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.dangerBd },
  confirmTitle: { color: colors.dangerFg, fontSize: 15.5, fontWeight: "800" },
  confirmText: { color: colors.dangerFg, fontSize: 14, lineHeight: 19 },
  body: { flexDirection: "row", minHeight: 300 },
  // Wide enough for "Documents" and "Downloads" whole at this size: at 112
  // they broke mid-word ("Documen/ts").
  places: { width: 124, borderRightWidth: 1, borderRightColor: colors.border, paddingVertical: 4, backgroundColor: "#fafcfb" },
  place: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, paddingHorizontal: 5, marginHorizontal: 4, borderRadius: 8 },
  placeOn: { backgroundColor: colors.primarySoft },
  placeText: { flex: 1, color: colors.text, fontSize: 12.5, fontWeight: "600" },
  count: { color: colors.primary, fontSize: 11.5, fontWeight: "800" },
  list: { flex: 1, padding: 4, gap: 2 },
  item: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 50, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 8 },
  itemOn: { backgroundColor: "#dcebe4" },
  name: { color: colors.text, fontSize: 14, fontWeight: "600" },
  meta: { color: colors.subtle, fontSize: 11.5 },
  rename: { borderWidth: 1.5, borderColor: colors.primary, borderRadius: 6, paddingHorizontal: 6, height: 34, fontSize: 14, color: colors.text, backgroundColor: "#fff" },
  empty: { color: colors.subtle, fontSize: 13.5, padding: 12 },
  status: { paddingHorizontal: 10, paddingVertical: 8, gap: 4, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.well },
  statusText: { color: colors.subtle, fontSize: 12 },
  said: { color: colors.text, fontSize: 13.5, lineHeight: 19 },
});
