// A subject's mark sheet for one term, the reason a teacher installs the
// School app. Two ways in, chosen at the top:
//
// - One by one: a student at a time, their components as big boxes and a
//   number pad under the thumb. Next moves to the next box still empty
//   (sheet.ts nextGap); nothing moves by itself. A box that moved on when
//   its mark looked full (an 8 out of 10) made "8, Next, 7" put the 7 a box
//   too far, and a 7.5 could not be typed at all (cloud test 2026-11-20).
//   Previous / Next student, and a list to jump to anyone.
// - By column: one component (say CA1) for the whole class, a box a row,
//   the phone's number keyboard with a bar of its own over it (up, down,
//   Done), going down the list as the paper mark book goes.
//
// Both hold at every text size: the numbers are capped where a grid of
// them has no room to grow (NUM_SCALE), and the pad's keys shrink to the
// room left under the boxes.
//
// No Save button: marks save a moment after they are typed and are kept on
// the phone until the school has them (useMarkSaver). Locked sheets
// (submitted, approved, released) say why, as the website does; a school
// admin may change approved ones after giving a reason, which is audited.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList, InputAccessoryView, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type LayoutChangeEvent,
} from "react-native";
import { Modal } from "@/components/Modal";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, currentOrigin } from "@/api/client";
import type { Sheet } from "@/api/school";
import { Icon } from "@/components/Icon";
import { KeyboardRoom, useFieldReveal } from "@/components/KeyboardRoom";
import { Screen } from "@/components/Screen";
import { Badge, Button, ErrorBox, Loading, Note, Segmented, tap } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, radius, useColors } from "@/lib/theme";
import { useBottomRoom } from "@/lib/bottomRoom";
import { errText } from "./hooks";
import {
  cellError, changeCount, changes, completeCount, editRule, isComplete, maxTotal, nextBox, nextGap, padKey, pendingKey, rowTotal, setCell,
  sheetKey, statusLabel, statusTone, withUnsent, type Grid,
} from "./sheet";
import { loadPending, useMarkSaver, type SaveState } from "./useMarkSaver";

export function SheetScreen({ classSubjectId, termId }: { classSubjectId: number; termId: number }) {
  const q = useQuery({
    queryKey: sheetKey(classSubjectId, termId),
    queryFn: () => api.get("/api/v1/results/class-subjects/{id}/sheet", { params: { id: classSubjectId }, query: { term_id: termId } }),
    // The sheet is the teacher's working copy: it is not reloaded under
    // their fingers when the app comes back to the front (meta.sitting),
    // nor on a reconnect (staleTime). It is read afresh every time it is
    // opened, though: the copy kept on the phone (for a week) is only what
    // the sheet showed last, and opened from that alone, marks saved since
    // (by this teacher, another phone or the office) were missing.
    meta: { sitting: true },
    staleTime: Infinity,
    refetchOnMount: "always",
  });
  const roles = useSchoolRoles();
  // Whose marks these are: unsent ones are kept under the person's id
  // (sheet.ts pendingKey). The same query Home keeps, so it is on the
  // phone already, with or without a signal.
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => api.get("/api/v1/auth/me"), staleTime: 10 * 60_000 });
  const userId = me.data?.id;
  const storageKey = userId ? pendingKey(currentOrigin(), userId, classSubjectId, termId) : "";
  const [grid, setGridState] = useState<Grid | null>(null);
  const [restored, setRestored] = useState(0);
  // Bumped when the school's fresh copy replaces the phone's before any
  // mark was typed, so the one-by-one view starts again at the first gap
  // of what the school has, not of the older copy shown meanwhile. Once:
  // a save writing into the cache must not move the teacher.
  const [view, setView] = useState(0);
  const loaded = useRef(false);
  const settled = useRef(false);
  const fresh = q.isFetchedAfterMount;
  // The grid as now on screen, for the effect below (written in an effect,
  // read only there).
  const gridNow = useRef<Grid | null>(null);
  useEffect(() => { gridNow.current = grid; }, [grid]);

  // The sheet as loaded, with any marks this phone still had unsent. On
  // opening, those come from the phone's store; when the school's copy is
  // read again later (opening shows the phone's copy at once, then the
  // fresh one; a save writes into it), from the grid on screen, so what is
  // typed and not yet sent stays in its box.
  useEffect(() => {
    if (!q.data || !storageKey) return;
    const sheet = q.data;
    if (loaded.current) {
      if (fresh && !settled.current) {
        settled.current = true;
        if (gridNow.current && !changeCount(gridNow.current)) setView((v) => v + 1);
      }
      setGridState((cur) => (cur ? withUnsent(sheet, changes(cur)) : cur));
      return;
    }
    let live = true;
    loadPending(storageKey).then((rows) => {
      if (!live) return;
      loaded.current = true;
      settled.current = fresh;
      setGridState(withUnsent(sheet, rows));
      setRestored(rows.reduce((n, r) => n + Object.keys(r.scores).length, 0));
    });
    return () => { live = false; };
  }, [q.data, storageKey, fresh]);

  const title = q.data ? q.data.class_subject.subject_name : "Mark sheet";
  if (me.error && !me.data) return <Screen title={title}><ErrorBox message={errText(me.error)} onRetry={() => me.refetch()} /></Screen>;
  // A failed read with a copy on the phone opens that copy: with no signal
  // in the classroom the sheet is still there to type into.
  if (q.error && !q.data) return <Screen title={title}><ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /></Screen>;
  if (!q.data || !grid) return <Screen title={title}><Loading label="Opening the mark sheet…" /></Screen>;
  // What the person may do, whatever view they are in (lib/roles.ts held).
  return <SheetBody sheet={q.data} grid={grid} setGrid={setGridState} admin={roles.held.office} storageKey={storageKey} restored={restored} view={view} />;
}

function SheetBody({ sheet, grid, setGrid, admin, storageKey, restored, view }: {
  sheet: Sheet;
  grid: Grid; setGrid: React.Dispatch<React.SetStateAction<Grid | null>>; admin: boolean; storageKey: string; restored: number; view: number;
}) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const rule = editRule(sheet.status, admin);
  const [reason, setReason] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const readOnly = rule.mode === "locked" || (rule.mode === "reason" && !unlocked);
  const [mode, setMode] = useState<"one" | "column">("one");
  const update = (f: (g: Grid) => Grid) => setGrid((g) => (g ? f(g) : g));
  const saver = useMarkSaver({
    classSubjectId: sheet.class_subject.id, termId: sheet.term_id, storageKey, grid, setGrid: update,
    reason: rule.mode === "reason" ? reason.trim() : undefined, enabled: !readOnly,
  });
  const done = completeCount(grid);
  const cs = sheet.class_subject as typeof sheet.class_subject & { level_name?: string; arm_name?: string };

  return (
    <Screen title={sheet.class_subject.subject_name} scroll={false}>
      <View style={st.top}>
        <Badge label={statusLabel(sheet.status)} tone={statusTone(sheet.status)} />
        <Text style={[st.meta, { flex: 1 }]} numberOfLines={1} maxFontSizeMultiplier={NUM_SCALE}>{`${done} of ${grid.students.length} complete${cs.arm_name ? ` · ${cs.level_name} ${cs.arm_name}` : ""}`}</Text>
        <SaveLine state={saver.state} pending={saver.pending} readOnly={readOnly} onRetry={() => { saver.clearRefusal(); saver.saveNow(); }} />
      </View>
      {restored > 0 ? <Note tone="info" text={`${restored} mark${restored === 1 ? "" : "s"} typed earlier on this phone ${restored === 1 ? "is" : "are"} being sent.`} style={st.note} /> : null}
      {rule.note ? <Note tone={rule.mode === "locked" ? "info" : "warn"} text={rule.note} style={st.note} /> : null}
      {rule.mode === "reason" && !unlocked ? (
        <View style={st.reason}>
          <TextInput value={reason} onChangeText={setReason} placeholder="Why are these marks changing?" placeholderTextColor={colors.subtle}
            style={st.reasonInput} accessibilityLabel="Reason for the change" />
          <Button small kind="primary" label="Change marks" disabled={!reason.trim()} onPress={() => setUnlocked(true)} />
        </View>
      ) : null}
      {grid.students.length === 0 ? (
        <Note text="No students are in this class this year." style={st.note} />
      ) : (
        <>
          <View style={{ paddingHorizontal: gutter, paddingBottom: 10 }}>
            <Segmented value={mode} options={[["one", "One by one"], ["column", "By column"]]} onChange={setMode} />
          </View>
          {mode === "one"
            ? <OneByOne key={view} grid={grid} update={update} readOnly={readOnly} brand={b.primary} />
            : <ByColumn key={view} grid={grid} update={update} readOnly={readOnly} />}
        </>
      )}
    </Screen>
  );
}

/** Where the marks stand: saving, saved, waiting for a connection, refused. */
function SaveLine({ state, pending, readOnly, onRetry }: { state: SaveState; pending: number; readOnly: boolean; onRetry: () => void }) {
  const colors = useColors();
  const st = useSt();
  if (readOnly) return <Text style={st.saveText} maxFontSizeMultiplier={NUM_SCALE}>Read only</Text>;
  let text = pending ? `${pending} to save` : "All saved";
  let tone: string = pending ? colors.muted : colors.ok;
  if (state.kind === "saving") { text = "Saving…"; tone = colors.muted; }
  if (state.kind === "offline") { text = `${pending} waiting for a connection`; tone = colors.warnFg; }
  if (state.kind === "refused") {
    return (
      <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={`Not saved: ${state.message}. Try again`}>
        <Text style={[st.saveText, { color: colors.dangerFg }]} numberOfLines={2}>{`Not saved: ${state.message} · Try again`}</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }} accessibilityLiveRegion="polite">
      {!pending && state.kind !== "saving" ? <Icon name="check" size={15} color={colors.ok} /> : null}
      <Text style={[st.saveText, { color: tone }]} maxFontSizeMultiplier={NUM_SCALE} testID="save-state">{text}</Text>
    </View>
  );
}

// ── One by one ───────────────────────────────────────────────────────────

const PAD = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], [".", "0", "back"]];

// How far the one-by-one numbers may grow with the phone's text size. The
// boxes and the pad are a grid of fixed width: at the largest sizes an exam
// mark wrapped ("41." over "5"), a CA showed as "6./5" and the pad was
// pushed off the screen (cloud test 2026-11-20). 1.3 is the "extra extra
// large" setting's size, well past the default; past it they stay put.
const NUM_SCALE = 1.3;
// The pad's keys, at their tallest and their shortest.
const KEY_MAX = 56;
const KEY_MIN = 40;
const PAD_GAP = 8;
const PAD_TOP = 10;

/** The height of each of the pad's `rows` rows of keys in `room` points
 * (what is left under the student and the boxes): as tall as fits, between
 * KEY_MIN and KEY_MAX. Before the room is measured, the usual size. */
export function keyHeight(room: number | null, rows: number): number {
  if (room === null) return KEY_MAX;
  return Math.max(KEY_MIN, Math.min(KEY_MAX, Math.floor((room - PAD_GAP * (rows - 1)) / rows)));
}

function OneByOne({ grid, update, readOnly, brand }: { grid: Grid; update: (f: (g: Grid) => Grid) => void; readOnly: boolean; brand: string }) {
  // The words on the brand-coloured Next key: white, or dark on a pale
  // school colour (brandFrom), as every brand button.
  const onBrand = useBrand().onPrimary;
  const colors = useColors();
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const padBottom = useBottomRoom(14);
  // The keys take the room left under the student and the boxes: on a small
  // phone (an iPhone SE) or at a large text size, five rows of 56-point keys
  // ran off the screen's foot. Measured, not guessed from the window.
  const [whole, setWhole] = useState<number | null>(null);
  const [top, setTop] = useState<number | null>(null);
  const rows = PAD.length + 1;
  const room = whole !== null && top !== null ? whole - top - PAD_TOP - padBottom : null;
  const keySize = { height: keyHeight(room, rows) };
  const short = useWindowDimensions().height < 740;
  // The first student with a gap, so reopening a half-done sheet carries on.
  const firstGap = Math.max(0, grid.students.findIndex((s) => !isComplete(grid, s.id)));
  const [row, setRow] = useState(firstGap);
  const [col, setCol] = useState(() => {
    const s = grid.students[firstGap];
    const c = s ? grid.components.findIndex((x) => (grid.typed[s.id]?.[x.name] ?? "") === "") : 0;
    return Math.max(0, c);
  });
  // A box just moved into is typed over, not added to: tapping 8 into a box
  // that shows 15 means 8, as on a calculator after "=".
  const fresh = useRef(true);
  const [picking, setPicking] = useState(false);
  const student = grid.students[row];
  const comp = grid.components[col];

  const go = (r: number, c: number) => { setRow(r); setCol(c); fresh.current = true; };
  const press = (key: string) => {
    if (readOnly || !student || !comp) return;
    tap();
    const was = grid.typed[student.id]?.[comp.name] ?? "";
    const base = fresh.current && key !== "back" ? "" : was;
    const next = padKey(base, key, comp.weight);
    fresh.current = false;
    update((g) => setCell(g, student.id, comp.name, next));
  };
  // The next box still to fill; past the last gap, the next box in order.
  const nextOne = () => { const n = nextGap(grid, row, col) ?? nextBox(grid, row, col); if (n) go(n[0], n[1]); };
  if (!student) return null;
  const total = rowTotal(grid, student.id);
  const measure = (set: (h: number) => void) => (e: LayoutChangeEvent) => set(e.nativeEvent.layout.height);

  // In a scroller, as a last resort: at Android's largest font scale (2.0)
  // the header, the status line and the switch above grow too, and rows of
  // the pad sat below the screen with no way to them (cloud test
  // 2026-11-21). Where everything fits, nothing scrolls.
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} onLayout={measure(setWhole)} bounces={false} testID="one-by-one">
      <View onLayout={measure(setTop)}>
        <View style={st.studentCard}>
          <Pressable onPress={() => row > 0 && go(row - 1, 0)} disabled={row === 0} style={[st.arrow, row === 0 && { opacity: 0.3 }]}
            accessibilityRole="button" accessibilityLabel="Previous student" hitSlop={6}><Icon name="left" /></Pressable>
          <Pressable onPress={() => setPicking(true)} style={{ flex: 1, alignItems: "center" }} accessibilityRole="button"
            accessibilityLabel={`${student.name}, student ${row + 1} of ${grid.students.length}. Choose another student`}>
            <Text style={st.position} maxFontSizeMultiplier={NUM_SCALE}>{`${row + 1} of ${grid.students.length}`}</Text>
            <Text style={st.name} numberOfLines={1} maxFontSizeMultiplier={NUM_SCALE} testID="student-name">{student.name}</Text>
            <Text style={st.adm} maxFontSizeMultiplier={NUM_SCALE}>{student.admissionNo}</Text>
          </Pressable>
          <Pressable onPress={() => row + 1 < grid.students.length && go(row + 1, 0)} disabled={row + 1 >= grid.students.length}
            style={[st.arrow, row + 1 >= grid.students.length && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="Next student" hitSlop={6}>
            <Icon name="right" />
          </Pressable>
        </View>

        <View style={st.boxes}>
          {grid.components.map((c, j) => {
            const text = grid.typed[student.id]?.[c.name] ?? "";
            const err = cellError(grid, student.id, c.name);
            const on = j === col;
            // One line each, shrunk to the box rather than wrapped or cut:
            // "Assignment" and "41.5" fit a quarter of a phone's width.
            return (
              <Pressable key={c.name} onPress={() => { setCol(j); fresh.current = true; }} testID={`box-${c.name}`}
                style={[st.box, short && { minHeight: 80 }, on && { borderColor: brand, backgroundColor: colors.input, borderWidth: 2 }, !!err && { borderColor: colors.danger }]}
                accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${c.name} out of ${c.weight}: ${text || "no mark"}`}>
                <Text style={st.boxLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={NUM_SCALE}>{c.name}</Text>
                <Text style={[st.boxValue, !text && { color: colors.subtle }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}
                  maxFontSizeMultiplier={NUM_SCALE}>{text || "–"}</Text>
                <Text style={st.boxMax} numberOfLines={1} maxFontSizeMultiplier={NUM_SCALE}>{`/ ${c.weight}`}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={st.totalLine}>
          <Text style={st.totalLabel} maxFontSizeMultiplier={NUM_SCALE}>Total</Text>
          <Text style={st.total} maxFontSizeMultiplier={NUM_SCALE} testID="row-total">{`${total ?? "–"} / ${maxTotal(grid)}`}</Text>
        </View>
      </View>

      {readOnly ? null : <View style={[st.pad, { paddingBottom: padBottom }]} testID="mark-pad">
        {PAD.map((line, i) => (
          <View key={i} style={st.padRow}>
            {line.map((k) => (
              <Pressable key={k} onPress={() => press(k)} disabled={readOnly} testID={`key-${k}`}
                style={({ pressed }) => [st.key, keySize, pressed && { backgroundColor: colors.pressed }, readOnly && { opacity: 0.4 }]}
                accessibilityRole="button" accessibilityLabel={k === "back" ? "Delete" : k === "." ? "Point" : k}>
                {k === "back" ? <Icon name="left" size={26} /> : <Text style={st.keyText} maxFontSizeMultiplier={NUM_SCALE}>{k}</Text>}
              </Pressable>
            ))}
          </View>
        ))}
        <View style={st.padRow}>
          <Pressable onPress={() => { tap(); if (!readOnly && student && comp) update((g) => setCell(g, student.id, comp.name, "")); }}
            style={({ pressed }) => [st.key, keySize, st.clear, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Clear this mark">
            <Text style={[st.keyText, { fontSize: 17, color: colors.muted }]} numberOfLines={1} maxFontSizeMultiplier={NUM_SCALE}>Clear</Text>
          </Pressable>
          <Pressable onPress={() => { tap(); nextOne(); }} testID="key-next"
            style={({ pressed }) => [st.key, keySize, st.next, { backgroundColor: brand }, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel="Next box">
            <Text style={[st.keyText, { color: onBrand, fontSize: 18 }]} numberOfLines={1} maxFontSizeMultiplier={NUM_SCALE}>Next</Text>
            <Icon name="right" size={20} color={onBrand} />
          </Pressable>
        </View>
      </View>}

      <Modal visible={picking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicking(false)}>
        <StudentPicker grid={grid} onPick={(i) => { go(i, 0); setPicking(false); }} onClose={() => setPicking(false)} />
      </Modal>
    </ScrollView>
  );
}

function StudentPicker({ grid, onPick, onClose }: { grid: Grid; onPick: (i: number) => void; onClose: () => void }) {
  const colors = useColors();
  const st = useSt();
  const [q, setQ] = useState("");
  const list = useMemo(() => grid.students.map((s, i) => ({ s, i })).filter(({ s }) => !q || `${s.name} ${s.admissionNo}`.toLowerCase().includes(q.toLowerCase())), [grid.students, q]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.card }}>
      <View style={st.sheetHead}>
        <Text style={st.sheetTitle}>Students</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}><Icon name="x" /></Pressable>
      </View>
      <TextInput value={q} onChangeText={setQ} placeholder="Search by name" placeholderTextColor={colors.subtle} style={st.search} />
      <FlatList data={list} keyExtractor={({ s }) => String(s.id)} keyboardShouldPersistTaps="handled"
        renderItem={({ item: { s, i } }) => {
          const done = isComplete(grid, s.id);
          const total = rowTotal(grid, s.id);
          return (
            <Pressable onPress={() => onPick(i)} style={({ pressed }) => [st.pickRow, pressed && { backgroundColor: colors.well }]} accessibilityRole="button">
              <Icon name={done ? "tickFill" : "tick"} size={22} color={done ? colors.ok : colors.borderStrong} />
              <View style={{ flex: 1 }}>
                <Text style={st.pickName}>{s.name}</Text>
                <Text style={st.adm}>{s.admissionNo}</Text>
              </View>
              <Text style={st.pickTotal}>{total ?? ""}</Text>
            </Pressable>
          );
        }} />
    </SafeAreaView>
  );
}

// ── By column ────────────────────────────────────────────────────────────

// The bar over the phone's number keyboard in By column (iOS). React
// Native's own for a number pad is a floating key named after returnKeyType:
// it sat over the next row's box, and nothing closed the keyboard (cloud
// test 2026-11-20). This one is a full-width bar of its own, so it covers
// no row, with Done.
const BAR_ID = "mark-sheet-column-bar";

function ByColumn({ grid, update, readOnly }: { grid: Grid; update: (f: (g: Grid) => Grid) => void; readOnly: boolean }) {
  const colors = useColors();
  const st = useSt();
  const b = useBrand();
  const [col, setCol] = useState(0);
  const comp = grid.components[col];
  const inputs = useRef<(TextInput | null)[]>([]);
  // The row being typed in, for the bar's up and down.
  const at = useRef(0);
  // The list gives way to the keyboard (KeyboardRoom) and keeps the box
  // being typed in above it: when the keyboard opens, and when focus moves
  // down the list with the keyboard already up (reveal).
  const scroll = useRef<ScrollView>(null);
  const field = useFieldReveal(scroll, { below: 12 });
  const move = (by: number) => {
    const to = inputs.current[at.current + by];
    if (to) to.focus();
    else Keyboard.dismiss();
  };
  if (!comp) return null;
  return (
    <KeyboardRoom>
      {/* A tap beside the chips closes the keyboard too. */}
      <Pressable onPress={Keyboard.dismiss} accessible={false} style={st.chips}>
        {grid.components.map((c, j) => (
          <Pressable key={c.name} onPress={() => { tap(); setCol(j); }} style={[st.chip, j === col && { borderColor: b.primary, backgroundColor: b.soft }]}
            accessibilityRole="tab" accessibilityState={{ selected: j === col }}>
            <Text style={[st.chipText, j === col && { color: b.primary }]} maxFontSizeMultiplier={1.6}>{`${c.name} /${c.weight}`}</Text>
          </Pressable>
        ))}
      </Pressable>
      {/* A list of a class (tens of rows), all drawn: Next and the bar focus
          the row below, which a virtualised list may not have drawn. A tap
          on a row, or a drag of the list, closes the keyboard. */}
      <ScrollView ref={scroll} {...field.props} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }} testID="column-list">
        {grid.students.map((s, index) => {
          const err = cellError(grid, s.id, comp.name);
          return (
            <View key={s.id} style={st.colRow}>
              <View style={{ flex: 1 }}>
                <Text style={st.pickName} numberOfLines={1}>{s.name}</Text>
                {err ? <Text style={st.err}>{err}</Text> : <Text style={st.adm}>{s.admissionNo}</Text>}
              </View>
              <TextInput ref={(r) => { inputs.current[index] = r; }} value={grid.typed[s.id]?.[comp.name] ?? ""} editable={!readOnly}
                onChangeText={(t) => update((g) => setCell(g, s.id, comp.name, t))} keyboardType="decimal-pad" returnKeyType="next"
                submitBehavior="submit" onSubmitEditing={() => move(1)} selectTextOnFocus maxFontSizeMultiplier={NUM_SCALE}
                onFocus={() => { at.current = index; field.reveal(); }}
                inputAccessoryViewID={Platform.OS === "ios" ? BAR_ID : undefined}
                style={[st.colInput, !!err && { borderColor: colors.danger }]} accessibilityLabel={`${s.name}, ${comp.name} out of ${comp.weight}`} testID={`col-${s.id}`} />
            </View>
          );
        })}
      </ScrollView>
      {Platform.OS === "ios" ? (
        <InputAccessoryView nativeID={BAR_ID}>
          <View style={st.bar} testID="column-bar">
            <Pressable onPress={() => move(-1)} hitSlop={6} style={st.barKey} accessibilityRole="button" accessibilityLabel="Previous student"><Icon name="up" size={22} /></Pressable>
            <Pressable onPress={() => move(1)} hitSlop={6} style={st.barKey} accessibilityRole="button" accessibilityLabel="Next student"><Icon name="down" size={22} /></Pressable>
            <View style={{ flex: 1 }} />
            <Pressable onPress={Keyboard.dismiss} hitSlop={6} style={st.barKey} accessibilityRole="button" testID="column-done">
              <Text style={[st.barDone, { color: b.primary }]} maxFontSizeMultiplier={NUM_SCALE}>Done</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      ) : null}
    </KeyboardRoom>
  );
}

const useSt = makeStyles((colors) => ({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: gutter, paddingBottom: 10 },
  meta: { color: colors.muted, fontSize: 14, flexShrink: 1 },
  saveText: { color: colors.muted, fontSize: 13.5, fontWeight: "600" },
  note: { marginHorizontal: gutter, marginBottom: 10 },
  reason: { flexDirection: "row", gap: 8, paddingHorizontal: gutter, marginBottom: 10, alignItems: "center" },
  reasonInput: { flex: 1, height: 42, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.card, color: colors.text },
  studentCard: { flexDirection: "row", alignItems: "center", marginHorizontal: gutter, backgroundColor: colors.card, borderRadius: radius, padding: 10, borderWidth: 1, borderColor: colors.line, ...colors.shadow },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  position: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.4 },
  name: { color: colors.text, fontSize: 19, fontWeight: "800", marginTop: 2 },
  adm: { color: colors.subtle, fontSize: 13, marginTop: 1 },
  boxes: { flexDirection: "row", gap: 8, paddingHorizontal: gutter, marginTop: 12 },
  box: { flex: 1, minHeight: 92, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well, alignItems: "center", justifyContent: "center", paddingVertical: 8 },
  boxLabel: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  boxValue: { color: colors.text, fontSize: 30, fontWeight: "800", marginVertical: 2, fontVariant: ["tabular-nums"] },
  boxMax: { color: colors.subtle, fontSize: 12.5 },
  totalLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingHorizontal: gutter + 4, marginTop: 10 },
  totalLabel: { color: colors.muted, fontSize: 15, fontWeight: "600" },
  total: { color: colors.text, fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"] },
  pad: { marginTop: "auto", paddingHorizontal: gutter, paddingBottom: 14, paddingTop: PAD_TOP, gap: PAD_GAP },
  padRow: { flexDirection: "row", gap: PAD_GAP },
  key: { flex: 1, height: KEY_MAX, borderRadius: 14, backgroundColor: colors.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, ...colors.shadow, flexDirection: "row", gap: 6 },
  keyText: { color: colors.text, fontSize: 26, fontWeight: "600" },
  clear: { backgroundColor: colors.well, shadowOpacity: 0, elevation: 0 },
  next: { flex: 2, borderColor: "transparent" },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  search: { margin: 12, height: 44, borderRadius: 10, backgroundColor: colors.well, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pickName: { color: colors.text, fontSize: 16, fontWeight: "600" },
  pickTotal: { color: colors.muted, fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: gutter, paddingBottom: 8 },
  chip: { minHeight: 36, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, justifyContent: "center" },
  chipText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  colRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: gutter, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.card },
  // No vertical padding: Android's own (about 10 points a side) left a
  // large-font digit cut at the top and bottom of the 46-point box (cloud
  // test 2026-11-21); the digit is centred by the box's height.
  colInput: { width: 84, height: 46, paddingVertical: 0, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, textAlign: "center", textAlignVertical: "center", fontSize: 20, fontWeight: "700", color: colors.text, backgroundColor: colors.input },
  err: { color: colors.dangerFg, fontSize: 12.5, marginTop: 1 },
  bar: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 46, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  barKey: { minWidth: 44, height: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  barDone: { fontSize: 17, fontWeight: "700" },
}));
