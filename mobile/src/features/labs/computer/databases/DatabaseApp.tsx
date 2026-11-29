// The database program on a phone (web/src/complabs/databases/DatabaseApp.tsx
// and its views), on the website's own database and SQL engine (db.ts,
// sql.ts, qbe.ts), which are plain TypeScript: nothing is fetched, so the lab
// works with no connection.
//
// What a phone changes. The objects are a row of chips over the open
// object, where a desktop has them down the left. A drop-down list (a data
// type, a field size, a field in the query grid) is a sheet of choices
// from the bottom. The datasheet and the query grid slide sideways under a
// finger; a cell is typed in and taken when the keyboard's return is
// pressed or the box is left, as on the desktop.
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";

import { Icon, type IconName } from "@/components/Icon";
import { Button, Chip, tap } from "@/components/ui";
import { makeStyles, SchemeProvider, useColors } from "@/lib/theme";
import { DialogChoice, DialogField, LabDialog } from "../Dialog";
import { svgFont } from "../palette";
import {
  addField, addRel, clearFilter, clearKey, createQuery, createTable, dataTypes, deleteField, deleteQuery, deleteRecord, deleteRel, deleteTable, failed, fieldOf,
  filterNames, insert, numSizes, putQuery, queryOf, renameField, same, setFilter, setKey, setNumSize, setSort, setTextSize, setType, setValue, show, shownRows,
  sizeNames, tableOf, typeNames,
  type Cell, type DataType, type Db, type Done, type FilterOp, type Grid, type GridCol, type NumSize, type Open, type Query, type Rel, type Table,
} from "./db";
import { CRITERIA_ROWS, emptyCol, emptyGrid, sqlOf } from "./qbe";
import { runSafe, type Result } from "./sql";

type Change = (next: Done<Db>, done?: string) => boolean;
const CELL_W = 128;

function firstOpen(db: Db): Open | null {
  if (db.open && (db.open.kind === "rels" || db.open.name)) return db.open;
  const t = db.tables[0];
  return t ? { kind: "table", name: t.name, view: "datasheet" } : null;
}

type AppProps = { db: Db; onChange: (d: Db) => void; locked?: boolean };

/** The program's window. It is drawn as a real desktop database program
 * looks, light, in both schemes: everything in it (its buttons, chips and
 * dialog boxes too) takes the light palette, and the lab around it follows
 * the phone. */
export function DatabaseApp(props: AppProps) {
  return <SchemeProvider scheme="light"><DatabaseWindow {...props} /></SchemeProvider>;
}

function DatabaseWindow({ db, onChange, locked }: AppProps) {
  const st = useSt();
  const [open, setOpen] = useState<Open | null>(() => firstOpen(db));
  const [said, setSaid] = useState<{ text: string; bad: boolean }>({ text: "", bad: false });
  const [making, setMaking] = useState<null | "table" | "query">(null);
  const queryView = db.open?.kind === "query" ? db.open.view : "design";
  const change: Change = (next, done = "") => {
    if (locked) return false;
    if (failed(next)) { setSaid({ text: next, bad: true }); return false; }
    setSaid({ text: done, bad: false });
    onChange(next);
    return true;
  };
  const pick = (o: Open | null) => { setOpen(o); setSaid({ text: "", bad: false }); };
  const t = open?.kind === "table" ? tableOf(db, open.name) : undefined;
  const q = open?.kind === "query" ? queryOf(db, open.name) : undefined;

  return (
    <View style={st.window} pointerEvents={locked ? "none" : "auto"} testID="database">
      <View style={st.title}><Text style={st.titleText}>{`${db.name || "Database"}: Database`}</Text></View>
      <View style={st.tools}>
        <Button small icon="plus" label="New table" onPress={() => setMaking("table")} testID="db-new-table" />
        <Button small icon="search" label="New query" onPress={() => setMaking("query")} testID="db-new-query" />
        <Button small icon="key" label="Relationships" onPress={() => pick({ kind: "rels" })} testID="db-rels" />
      </View>
      <View style={st.objects} accessibilityLabel="Objects">
        <Text style={st.group}>Tables</Text>
        {db.tables.map((x) => <Chip key={x.name} label={x.name} icon="grid" on={open?.kind === "table" && open.name === x.name} onPress={() => pick({ kind: "table", name: x.name, view: open?.kind === "table" ? open.view : "datasheet" })} testID={`db-table-${x.name}`} />)}
        {db.queries.length > 0 ? <Text style={st.group}>Queries</Text> : null}
        {db.queries.map((x) => <Chip key={x.name} label={x.name} icon="search" on={open?.kind === "query" && open.name === x.name} onPress={() => pick({ kind: "query", name: x.name, view: "datasheet" })} testID={`db-query-${x.name}`} />)}
      </View>
      <View style={st.main}>
        {open?.kind === "rels" ? <Relationships db={db} change={change} /> : null}
        {t && open?.kind === "table" ? (
          <>
            <ObjectHead name={t.name} icon="grid" views={[["design", "Design"], ["datasheet", "Datasheet"], ["form", "Form"]]} view={open.view}
              onView={(v) => pick({ ...open, view: v as "design" | "datasheet" | "form" })} onDelete={() => { if (change(deleteTable(db, t.name), `The table ${t.name} is deleted.`)) setOpen(null); }} />
            {open.view === "design" ? <DesignView db={db} t={t} change={change} /> : null}
            {open.view === "datasheet" ? <Datasheet db={db} t={t} change={change} /> : null}
            {open.view === "form" ? <FormView db={db} t={t} change={change} /> : null}
          </>
        ) : null}
        {q && open?.kind === "query" ? (
          <>
            <ObjectHead name={q.name} icon="search" views={[["design", "Design"], ["sql", "SQL"], ["datasheet", "Datasheet"]]} view={open.view}
              onView={(v) => pick({ ...open, view: v as "design" | "sql" | "datasheet" })} onDelete={() => { if (change(deleteQuery(db, q.name), `The query ${q.name} is deleted.`)) setOpen(null); }} />
            {open.view === "design" ? <QueryDesign db={db} q={q} change={change} onRun={() => pick({ ...open, view: "datasheet" })} /> : null}
            {open.view === "sql" ? <QuerySql db={db} q={q} change={change} onRun={() => pick({ ...open, view: "datasheet" })} /> : null}
            {open.view === "datasheet" ? <QueryResult db={db} q={q} /> : null}
          </>
        ) : null}
        {!t && !q && open?.kind !== "rels" ? <Text style={st.empty}>Nothing is open.</Text> : null}
      </View>
      {said.text ? <Text style={[st.said, said.bad && st.saidBad]} accessibilityLiveRegion="polite" testID="db-said">{said.text}</Text> : null}
      {making ? <NameDialog what={making} onCancel={() => setMaking(null)} onDone={(name) => {
        const next = making === "table" ? createTable(db, name) : createQuery(db, name, emptyGrid(db.tables.length === 1 ? [db.tables[0]?.name ?? ""] : []));
        if (failed(next)) return next;
        change(next, making === "table" ? `The table ${name.trim()} is made. Give it its fields here, in Design view.` : `The query ${name.trim()} is made.`);
        setOpen(making === "table" ? { kind: "table", name: name.trim(), view: "design" } : { kind: "query", name: name.trim(), view: queryView });
        setMaking(null);
        return null;
      }} /> : null}
    </View>
  );
}

function ObjectHead({ name, icon, views, view, onView, onDelete }: { name: string; icon: IconName; views: [string, string][]; view: string; onView: (v: string) => void; onDelete: () => void }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={{ gap: 8 }}>
      <View style={st.headRow}>
        <Icon name={icon} size={18} color={colors.text} />
        <Text style={st.objName} numberOfLines={2}>{name}</Text>
        <Pressable onPress={() => { tap(); onDelete(); }} accessibilityRole="button" accessibilityLabel={`Delete ${name}`} style={st.iconBtn} testID="db-delete-object"><Icon name="trash" size={18} color={colors.subtle} /></Pressable>
      </View>
      <View style={st.chips} accessibilityLabel="View">
        {views.map(([v, label]) => <Chip key={v} label={`${label} view`} on={v === view} onPress={() => onView(v)} testID={`db-view-${v}`} />)}
      </View>
    </View>
  );
}

function NameDialog({ what, onDone, onCancel }: { what: "table" | "query"; onDone: (name: string) => string | null; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [fault, setFault] = useState("");
  return (
    <LabDialog title={what === "table" ? "New table" : "New query"} confirmLabel="Create" onCancel={onCancel} onConfirm={() => setFault(onDone(name) ?? "")} testID="db-name-dialog">
      <DialogField label={what === "table" ? "Table name" : "Query name"} value={name} onChangeText={(v) => { setName(v); setFault(""); }} error={fault || undefined} autoCapitalize="words" testID="db-name" />
    </LabDialog>
  );
}

/** A box that keeps what is typed until it is taken (return, or leaving it); refused, it stays as typed and is marked. */
function CellEdit({ value, label, onCommit, width, numeric, testID }: { value: string; label: string; onCommit: (v: string) => boolean; width?: number; numeric?: boolean; testID?: string }) {
  const st = useSt();
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const take = () => {
    if (draft === null || draft === value) { setDraft(null); setBad(false); return; }
    if (onCommit(draft)) { setDraft(null); setBad(false); } else setBad(true);
  };
  return (
    <TextInput value={draft ?? value} onChangeText={(v) => { setDraft(v); setBad(false); }} onSubmitEditing={take} onEndEditing={take} accessibilityLabel={label} testID={testID}
      autoCapitalize="none" autoCorrect={false} spellCheck={false} keyboardType={numeric ? "number-pad" : "default"} returnKeyType="done"
      style={[st.cell, width ? { width } : { flex: 1 }, bad && st.cellBad]} />
  );
}

/** A drop-down list: the value, and a sheet of the choices when pressed. */
function Picker<T extends string>({ label, value, options, onPick, testID, width }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void; testID?: string; width?: number }) {
  const st = useSt();
  const colors = useColors();
  const [openSheet, setOpenSheet] = useState(false);
  const [choice, setChoice] = useState<T>(value);
  const shown = options.find(([v]) => v === value)?.[1] ?? "—";
  return (
    <>
      <Pressable onPress={() => { tap(); setChoice(value); setOpenSheet(true); }} style={[st.picker, width ? { width } : { flex: 1 }]} accessibilityRole="button" accessibilityLabel={`${label}: ${shown}`} testID={testID}>
        <Text style={st.pickerText} numberOfLines={1}>{shown}</Text>
        <Icon name="down" size={16} color={colors.subtle} />
      </Pressable>
      {openSheet ? (
        <LabDialog title={label} confirmLabel="Choose" onCancel={() => setOpenSheet(false)} onConfirm={() => { setOpenSheet(false); if (choice !== value) onPick(choice); }}>
          <DialogChoice label={label} value={choice} options={options} onChange={setChoice} testID={testID ? `${testID}-choice` : undefined} />
        </LabDialog>
      ) : null}
    </>
  );
}

function Tick({ on, label, onPress, testID }: { on: boolean; label: string; onPress: () => void; testID?: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} style={st.tick} testID={testID}>
      <Icon name={on ? "tickFill" : "tick"} size={22} color={on ? colors.primary : colors.subtle} />
    </Pressable>
  );
}

// ------------------------------------------------------------------ Design view

const typeOptions = dataTypes.map((d) => [d, typeNames[d]] as const);
const sizeOptions = numSizes.map((n) => [n, sizeNames[n]] as const);

function DesignView({ db, t, change }: { db: Db; t: Table; change: Change }) {
  const st = useSt();
  const colors = useColors();
  const [name, setName] = useState("");
  const [type, setTypeOf] = useState<DataType>("text");
  return (
    <View style={{ gap: 8 }} accessibilityLabel={`${t.name}: design`}>
      {t.fields.map((f, i) => {
        const key = Boolean(t.key && same(t.key, f.name));
        return (
          <View key={`${i}-${f.name}`} style={st.field}>
            <View style={st.fieldRow}>
              <Pressable onPress={() => { tap(); if (key) change(clearKey(db, t.name), `${t.name} has no primary key now.`); else change(setKey(db, t.name, i), `${f.name} is the primary key of ${t.name}.`); }}
                accessibilityRole="button" accessibilityState={{ selected: key }} accessibilityLabel={`Primary key: ${f.name}`} style={[st.keyBtn, key && st.keyOn]} testID={`db-key-${f.name}`}>
                <Icon name="key" size={18} color={key ? colors.goldInk : colors.subtle} />
              </Pressable>
              <CellEdit value={f.name} label={`Field name ${i + 1}`} onCommit={(v) => change(renameField(db, t.name, i, v), `The field is now called ${v.trim()}.`)} testID={`db-fname-${i}`} />
              <Pressable onPress={() => { tap(); change(deleteField(db, t.name, i), `${f.name} is deleted.`); }} accessibilityRole="button" accessibilityLabel={`Delete field ${f.name}`} style={st.iconBtn}><Icon name="trash" size={18} color={colors.subtle} /></Pressable>
            </View>
            <View style={st.fieldRow}>
              <Picker label={`Data type of ${f.name}`} value={f.type} options={typeOptions} onPick={(v) => change(setType(db, t.name, i, v), `${f.name} is ${typeNames[v]} now.`)} testID={`db-type-${f.name}`} />
              {f.type === "text" ? <CellEdit value={String(f.size)} numeric width={96} label={`Field size of ${f.name}`} onCommit={(v) => change(setTextSize(db, t.name, i, Number(v.trim() || "x")), `${f.name} holds at most ${v.trim()} characters.`)} testID={`db-size-${f.name}`} /> : null}
              {f.type === "number" ? <Picker label={`Field size of ${f.name}`} value={f.num} options={sizeOptions} onPick={(v: NumSize) => change(setNumSize(db, t.name, i, v), `${f.name} is a ${sizeNames[v]}.`)} testID={`db-num-${f.name}`} /> : null}
            </View>
          </View>
        );
      })}
      <View style={[st.field, st.fieldNew]}>
        <TextInput value={name} onChangeText={setName} placeholder="New field name" placeholderTextColor={colors.subtle} accessibilityLabel="New field name" autoCapitalize="none" autoCorrect={false} style={[st.cell, st.boxed]} testID="db-new-field" />
        <View style={st.fieldRow}>
          <Picker label="New field's data type" value={type} options={typeOptions} onPick={setTypeOf} testID="db-new-type" />
          <Button small icon="plus" label="Add field" onPress={() => { if (change(addField(db, t.name, name, type), `${name.trim()} is added, as ${typeNames[type]}.`)) setName(""); }} testID="db-add-field" />
        </View>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ Datasheet view

function Datasheet({ db, t, change }: { db: Db; t: Table; change: Change }) {
  const st = useSt();
  const colors = useColors();
  const [col, setCol] = useState(0);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [filtering, setFiltering] = useState(false);
  if (t.fields.length === 0) return <Text style={st.empty}>{`${t.name} has no fields yet. Design it in Design view first.`}</Text>;
  const rows = shownRows(t);
  const f = t.fields[Math.min(col, t.fields.length - 1)];
  const add = () => { if (change(insert(db, t.name, draft), `The record is added: ${t.name} holds ${t.rows.length + 1}.`)) setDraft({}); };
  return (
    <View style={{ gap: 8 }}>
      <View style={st.chips}>
        <Text style={st.on}>{f?.name}</Text>
        <Button small icon="sort" label="Sort A to Z" onPress={() => f && change(setSort(db, t.name, { field: f.name, desc: false }), `Sorted by ${f.name}, A to Z (ascending).`)} testID="db-sort-asc" />
        <Button small icon="sort" label="Sort Z to A" onPress={() => f && change(setSort(db, t.name, { field: f.name, desc: true }), `Sorted by ${f.name}, Z to A (descending).`)} testID="db-sort-desc" />
        <Button small icon="sliders" label="Filter" onPress={() => setFiltering(true)} testID="db-filter" />
        {t.sort ? <Button small icon="x" label="Remove sort" onPress={() => change(setSort(db, t.name, null), "The sort is removed.")} /> : null}
        {t.filter ? <Button small icon="x" label="Remove filter" onPress={() => change(clearFilter(db, t.name), `All ${t.rows.length} records are shown.`)} testID="db-unfilter" /> : null}
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="handled" style={st.sheet}>
        <View>
          <View style={st.row}>
            <View style={st.sel} />
            {t.fields.map((x, i) => (
              <Pressable key={x.name} onPress={() => { tap(); setCol(i); }} style={[st.headCell, i === col && st.headOn]} accessibilityRole="button" accessibilityState={{ selected: i === col }} accessibilityLabel={`Column ${x.name}`} testID={`db-col-${x.name}`}>
                <Text style={st.headText} numberOfLines={1}>{`${t.key && same(t.key, x.name) ? "⚿ " : ""}${x.name}${t.sort && same(t.sort.field, x.name) ? (t.sort.desc ? " ↓" : " ↑") : ""}`}</Text>
              </Pressable>
            ))}
            <View style={st.sel} />
          </View>
          {rows.map((r) => {
            const rec = t.rows[r] ?? [];
            return (
              <View key={r} style={st.row}>
                <Text style={[st.sel, st.selText]}>{r + 1}</Text>
                {t.fields.map((x, i) => (
                  <View key={x.name} style={st.dataCell}>
                    {x.type === "yesno" ? <Tick on={rec[i] === 1} label={`${x.name}, record ${r + 1}`} onPress={() => change(setValue(db, t.name, r, i, rec[i] === 1 ? "No" : "Yes"))} /> :
                      x.type === "autonumber" ? <Text style={st.auto}>{show(x, rec[i] ?? null)}</Text> :
                        <CellEdit key={show(x, rec[i] ?? null)} value={show(x, rec[i] ?? null)} width={CELL_W} label={`${x.name}, record ${r + 1}`} onCommit={(v) => change(setValue(db, t.name, r, i, v))} testID={`db-cell-${r + 1}-${x.name}`} />}
                  </View>
                ))}
                <Pressable onPress={() => { tap(); change(deleteRecord(db, t.name, r), `Record ${r + 1} is deleted.`); }} style={st.sel} accessibilityRole="button" accessibilityLabel={`Delete record ${r + 1}`}><Icon name="trash" size={16} color={colors.subtle} /></Pressable>
              </View>
            );
          })}
          <View style={[st.row, st.newRow]}>
            <Text style={[st.sel, st.selText]}>*</Text>
            {t.fields.map((x) => (
              <View key={x.name} style={st.dataCell}>
                {x.type === "yesno" ? <Tick on={/^yes$/i.test(draft[x.name] ?? "")} label={`${x.name}, new record`} onPress={() => setDraft({ ...draft, [x.name]: /^yes$/i.test(draft[x.name] ?? "") ? "No" : "Yes" })} testID={`db-new-${x.name}`} /> :
                  x.type === "autonumber" ? <Text style={st.auto}>(New)</Text> :
                    <TextInput value={draft[x.name] ?? ""} onChangeText={(v) => setDraft({ ...draft, [x.name]: v })} accessibilityLabel={`${x.name}, new record`} autoCapitalize="none" autoCorrect={false} style={[st.cell, { width: CELL_W }]} testID={`db-new-${x.name}`} />}
              </View>
            ))}
            <Pressable onPress={() => { tap(); add(); }} style={st.sel} accessibilityRole="button" accessibilityLabel="Add record" testID="db-add-record"><Icon name="plus" size={18} color={colors.primary} /></Pressable>
          </View>
        </View>
      </ScrollView>
      <Text style={st.count}>{`Records shown: ${rows.length} of ${t.rows.length}${t.filter ? " (filtered)" : ""}`}</Text>
      {filtering ? <FilterDialog t={t} col={col} onCancel={() => setFiltering(false)} onDone={(name, op, text) => {
        const next = setFilter(db, t.name, name, op, text);
        if (failed(next)) return next;
        change(next, "Only the records that meet the filter are shown. The others are hidden, not deleted.");
        setFiltering(false);
        return null;
      }} /> : null}
    </View>
  );
}

function FilterDialog({ t, col, onDone, onCancel }: { t: Table; col: number; onDone: (field: string, op: FilterOp, text: string) => string | null; onCancel: () => void }) {
  const [name, setName] = useState(t.filter?.field ?? t.fields[col]?.name ?? "");
  const [op, setOp] = useState<FilterOp>(t.filter?.op ?? "eq");
  const [text, setText] = useState("");
  const [fault, setFault] = useState("");
  return (
    <LabDialog title="Filter" confirmLabel="Apply filter" onCancel={onCancel} onConfirm={() => setFault(onDone(name, op, text) ?? "")} testID="db-filter-dialog">
      <DialogChoice label="Field" value={name} options={t.fields.map((x) => [x.name, x.name] as const)} onChange={setName} testID="db-filter-field" />
      <DialogChoice label="Condition" value={op} options={(Object.keys(filterNames) as FilterOp[]).map((o) => [o, filterNames[o]] as const)} onChange={setOp} testID="db-filter-op" />
      <DialogField label="Value" value={text} onChangeText={(v) => { setText(v); setFault(""); }} error={fault || undefined} autoCapitalize="none" testID="db-filter-value" />
    </LabDialog>
  );
}

// ------------------------------------------------------------------ Form view

function FormView({ db, t, change }: { db: Db; t: Table; change: Change }) {
  const st = useSt();
  const [at, setAt] = useState(t.rows.length > 0 ? 0 : t.rows.length);
  const [draft, setDraft] = useState<Record<string, string>>({});
  if (t.fields.length === 0) return <Text style={st.empty}>{`${t.name} has no fields yet. Design it in Design view first.`}</Text>;
  const n = t.rows.length;
  const fresh = at >= n;
  const rec = t.rows[at] ?? [];
  const go = (i: number) => { setAt(Math.max(0, Math.min(n, i))); setDraft({}); };
  return (
    <View style={{ gap: 10 }}>
      <View style={st.form} accessibilityLabel={`${t.name}: form`}>
        {t.fields.map((x, i) => (
          <View key={x.name} style={{ gap: 4 }}>
            <Text style={st.flabel}>{x.name}</Text>
            {x.type === "yesno" ? (
              <Tick on={fresh ? /^yes$/i.test(draft[x.name] ?? "") : rec[i] === 1} label={x.name} testID={`db-form-${x.name}`}
                onPress={() => (fresh ? setDraft({ ...draft, [x.name]: /^yes$/i.test(draft[x.name] ?? "") ? "No" : "Yes" }) : change(setValue(db, t.name, at, i, rec[i] === 1 ? "No" : "Yes")))} />
            ) : x.type === "autonumber" ? <Text style={st.auto}>{fresh ? "(New)" : show(x, rec[i] ?? null)}</Text>
              : fresh ? <TextInput value={draft[x.name] ?? ""} onChangeText={(v) => setDraft({ ...draft, [x.name]: v })} accessibilityLabel={x.name} autoCapitalize="none" autoCorrect={false} style={[st.cell, st.boxed]} testID={`db-form-${x.name}`} />
                : <CellEdit key={`${at}-${show(x, rec[i] ?? null)}`} value={show(x, rec[i] ?? null)} label={x.name} onCommit={(v) => change(setValue(db, t.name, at, i, v))} testID={`db-form-${x.name}`} />}
          </View>
        ))}
        {fresh ? <Button kind="primary" small icon="check" label="Save record" onPress={() => { if (change(insert(db, t.name, draft), `Saved. ${t.name} holds ${n + 1} records.`)) { setDraft({}); setAt(n); } }} testID="db-save-record" /> : null}
      </View>
      <View style={st.chips}>
        <Button small icon="previous" label="First" disabled={n === 0 || at === 0} onPress={() => go(0)} accessibilityLabel="First record" />
        <Button small icon="left" label="Previous" disabled={at === 0} onPress={() => go(at - 1)} accessibilityLabel="Previous record" testID="db-prev" />
        <Button small icon="right" label="Next" disabled={fresh} onPress={() => go(at + 1)} accessibilityLabel="Next record" testID="db-next" />
        <Button small icon="next" label="Last" disabled={n === 0 || at === n - 1} onPress={() => go(n - 1)} accessibilityLabel="Last record" />
        <Button small icon="plus" label="New record" disabled={fresh} onPress={() => go(n)} testID="db-new-record" />
      </View>
      <Text style={st.count} testID="db-record-at">{fresh ? `New record (${n} saved)` : `Record ${at + 1} of ${n}`}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ queries

const rowNames = ["Criteria", "or", "or (2)"] as const;
const sortOptions = [["", "(not sorted)"], ["asc", "Ascending"], ["desc", "Descending"]] as const;

function QueryDesign({ db, q, change, onRun }: { db: Db; q: Query; change: Change; onRun: () => void }) {
  const st = useSt();
  if (!q.grid) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={st.empty}>This query was written in SQL view.</Text>
        <Button small icon="reset" label="Start again in the grid" onPress={() => change(putQuery(db, { ...q, grid: emptyGrid(), sql: "" }), "The SQL is gone; build the query in the grid.")} />
      </View>
    );
  }
  const grid: Grid = q.grid;
  const set = (g: Grid) => change(putQuery(db, { ...q, grid: g }));
  const setCol = (i: number, c: Partial<GridCol>) => set({ ...grid, cols: grid.cols.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const fields = grid.tables.map((n) => tableOf(db, n)).filter((t): t is Table => Boolean(t)).flatMap((t) => t.fields.map((f) => `${t.name}.${f.name}`));
  const options = [["", "—"] as const, ...fields.map((o) => [o, o] as const)];
  const compiled = sqlOf(db, q);
  return (
    <View style={{ gap: 10 }}>
      <View style={st.chips} accessibilityLabel="Tables in the query">
        {db.tables.map((t) => {
          const on = grid.tables.some((n) => same(n, t.name));
          return <Chip key={t.name} label={t.name} icon={on ? "check" : "plus"} on={on} testID={`db-qtable-${t.name}`} onPress={() => set({
            tables: on ? grid.tables.filter((n) => !same(n, t.name)) : [...grid.tables, t.name],
            cols: on ? grid.cols.map((c) => (c.field.toLowerCase().startsWith(`${t.name.toLowerCase()}.`) ? emptyCol() : c)) : grid.cols,
          })} />;
        })}
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="handled" style={st.sheet} contentContainerStyle={{ padding: 6, gap: 6 }}>
        <View style={st.qlabels}>
          {["Field", "Sort", "Show", ...rowNames].map((r) => <Text key={r} style={st.qlabel}>{r}</Text>)}
        </View>
        {grid.cols.map((c, i) => (
          <View key={i} style={st.qcol}>
            <Picker label={`Field, column ${i + 1}`} value={c.field} options={options} onPick={(v) => setCol(i, { field: v })} width={150} testID={`db-qfield-${i + 1}`} />
            <Picker label={`Sort, column ${i + 1}`} value={c.sort} options={sortOptions} onPick={(v) => setCol(i, { sort: v })} width={150} testID={`db-qsort-${i + 1}`} />
            <View style={st.qshow}><Tick on={c.show} label={`Show, column ${i + 1}`} onPress={() => setCol(i, { show: !c.show })} testID={`db-qshow-${i + 1}`} /></View>
            {Array.from({ length: CRITERIA_ROWS }, (_, r) => (
              <TextInput key={r} value={c.criteria[r] ?? ""} accessibilityLabel={`${rowNames[r]}, column ${i + 1}`} autoCapitalize="none" autoCorrect={false} style={[st.cell, st.boxed, { width: 150 }]} testID={`db-qcrit-${r}-${i + 1}`}
                onChangeText={(v) => setCol(i, { criteria: c.criteria.map((x, k) => (k === r ? v : x)) as GridCol["criteria"] })} />
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={st.chips}>
        <Button small icon="plus" label="Add a column" disabled={grid.cols.length >= 8} onPress={() => set({ ...grid, cols: [...grid.cols, emptyCol()] })} />
        <Button small kind="primary" icon="play" label="Run" onPress={onRun} testID="db-run" />
      </View>
      {!compiled.ok && grid.tables.length > 0 ? <Text style={st.count}>{compiled.error}</Text> : null}
    </View>
  );
}

function QuerySql({ db, q, change, onRun }: { db: Db; q: Query; change: Change; onRun: () => void }) {
  const st = useSt();
  const colors = useColors();
  const compiled = sqlOf(db, q);
  const text = q.grid ? (compiled.ok ? compiled.sql : "") : q.sql;
  return (
    <View style={{ gap: 8 }}>
      <TextInput value={text} multiline accessibilityLabel="SQL" placeholder="SELECT … FROM … WHERE … ORDER BY … ;" placeholderTextColor={colors.subtle} autoCapitalize="none" autoCorrect={false} spellCheck={false}
        style={st.sql} onChangeText={(v) => change(putQuery(db, { ...q, grid: null, sql: v }))} testID="db-sql" />
      <Button small kind="primary" icon="play" label="Run" onPress={onRun} testID="db-run" />
    </View>
  );
}

function QueryResult({ db, q }: { db: Db; q: Query }) {
  const st = useSt();
  const compiled = sqlOf(db, q);
  const ran = compiled.ok ? runSafe(db, compiled.sql) : { ok: false as const, error: compiled.error };
  if (!ran.ok) return <Text style={[st.said, st.saidBad]} testID="db-query-error">{ran.error}</Text>;
  return <ResultTable result={ran.result} />;
}

function ResultTable({ result }: { result: Result }) {
  const st = useSt();
  const text = (v: Cell, i: number) => { const type = result.columns[i]?.type; return type ? show({ type }, v) : v === null ? "" : String(v); };
  return (
    <View style={{ gap: 6 }}>
      <ScrollView horizontal style={st.sheet}>
        <View testID="db-result">
          <View style={st.row}>{result.columns.map((c, i) => <View key={i} style={st.headCell}><Text style={st.headText} numberOfLines={1}>{c.name}</Text></View>)}</View>
          {result.rows.map((r, j) => <View key={j} style={st.row}>{r.map((v, i) => <View key={i} style={st.dataCell}><Text style={st.out} numberOfLines={1}>{text(v, i)}</Text></View>)}</View>)}
        </View>
      </ScrollView>
      <Text style={st.count}>{`${result.rows.length} record${result.rows.length === 1 ? "" : "s"}`}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ Relationships

function Relationships({ db, change }: { db: Db; change: Change }) {
  const st = useSt();
  const colors = useColors();
  const keyed = db.tables.filter((t) => t.key);
  const [parent, setParent] = useState(keyed[0]?.name ?? "");
  const [child, setChild] = useState(db.tables.find((t) => !same(t.name, keyed[0]?.name ?? ""))?.name ?? "");
  const [fk, setFk] = useState("");
  const [enforce, setEnforce] = useState(true);
  const p = tableOf(db, parent);
  const c = tableOf(db, child);
  const fkName = c && fieldOf(c, fk) ? fk : (c?.fields.find((f) => p?.key && same(f.name, p.key))?.name ?? c?.fields[0]?.name ?? "");
  const tables = db.tables.map((t) => [t.name, t.name] as const);
  return (
    <View style={{ gap: 12 }}>
      <Text style={st.objName}>Relationships</Text>
      {db.rels.length === 0 ? <Text style={st.empty}>No relationships yet.</Text> : null}
      {db.rels.map((r, i) => (
        <View key={`${r.parent}-${r.child}-${r.childField}`} style={{ gap: 6 }}>
          <RelFigure db={db} rel={r} />
          <View style={st.headRow}>
            <Text style={[st.count, { flex: 1 }]}>{`One ${r.parent} to many ${r.child}: ${r.parent}.${r.parentField} = ${r.child}.${r.childField}. Referential integrity ${r.enforce ? "enforced" : "not enforced"}.`}</Text>
            <Pressable onPress={() => { tap(); change(deleteRel(db, i), "The relationship is deleted."); }} accessibilityRole="button" accessibilityLabel={`Delete the relationship between ${r.parent} and ${r.child}`} style={st.iconBtn}><Icon name="trash" size={18} color={colors.subtle} /></Pressable>
          </View>
        </View>
      ))}
      <View style={st.relForm} accessibilityLabel="New relationship">
        <Text style={st.flabel}>Primary table (one)</Text>
        <Picker label="Primary table (one)" value={parent} options={tables} onPick={setParent} testID="db-rel-parent" />
        <Text style={st.count}>{p?.key ? `Key: ${p.key}` : "No primary key"}</Text>
        <Text style={st.flabel}>Related table (many)</Text>
        <Picker label="Related table (many)" value={child} options={tables} onPick={(v) => { setChild(v); setFk(""); }} testID="db-rel-child" />
        <Text style={st.flabel}>Foreign key</Text>
        <Picker label="Foreign key" value={fkName} options={(c?.fields ?? []).map((f) => [f.name, f.name] as const)} onPick={setFk} testID="db-rel-fk" />
        <View style={st.headRow}><Tick on={enforce} label="Enforce referential integrity" onPress={() => setEnforce(!enforce)} testID="db-rel-enforce" /><Text style={st.body}>Enforce referential integrity</Text></View>
        <Button small icon="key" label="Create relationship" onPress={() => change(addRel(db, { parent, parentField: "", child, childField: fkName, enforce }), `${parent} is joined to ${child}.`)} testID="db-rel-create" />
      </View>
    </View>
  );
}

// Two tables as the Relationships window draws them: the key joined to the foreign key, 1 at one end and ∞ at the other.
function RelFigure({ db, rel }: { db: Db; rel: Rel }) {
  const colors = useColors();
  const p = tableOf(db, rel.parent);
  const c = tableOf(db, rel.child);
  if (!p || !c) return null;
  const W = 140; const ROW = 20; const HEAD = 26; const GAP = 60;
  const h = HEAD + Math.max(p.fields.length, c.fields.length) * ROW + 8;
  const y = (i: number) => HEAD + i * ROW + ROW / 2 + 2;
  const pi = p.fields.findIndex((f) => same(f.name, rel.parentField));
  const ci = c.fields.findIndex((f) => same(f.name, rel.childField));
  const box = (t: Table, x: number, mark: number) => (
    <>
      <Rect x={x} y={1} width={W} height={HEAD + t.fields.length * ROW + 6} rx={6} fill={colors.card} stroke={colors.borderStrong} strokeWidth={1.2} />
      <Rect x={x} y={1} width={W} height={HEAD} rx={6} fill={colors.well} />
      <SvgText x={x + 10} y={18} fontSize={12.5} fontWeight="700" fill={colors.text} fontFamily={svgFont}>{t.name}</SvgText>
      {t.fields.map((f, i) => {
        const key = Boolean(t.key && same(t.key, f.name));
        return <SvgText key={f.name} x={x + 10} y={y(i) + 4} fontSize={12} fontWeight={i === mark || key ? "700" : "400"} fill={i === mark ? colors.primary : key ? colors.text : colors.muted} fontFamily={svgFont}>{key ? `${f.name} (key)` : f.name}</SvgText>;
      })}
    </>
  );
  const x1 = W + 1; const x2 = W + GAP - 1;
  return (
    <Svg width="100%" height={h} viewBox={`0 0 ${2 * W + GAP + 2} ${h}`} accessibilityLabel={`${rel.parent}.${rel.parentField} joined to ${rel.child}.${rel.childField}, one to many`}>
      {box(p, 1, pi)}
      {box(c, W + GAP + 1, ci)}
      <Path d={`M${x1} ${y(pi)} H${x1 + 12} L${x2 - 12} ${y(ci)} H${x2}`} stroke={rel.enforce ? colors.primary : colors.subtle} strokeWidth={rel.enforce ? 2.5 : 1.5} fill="none" />
      <SvgText x={x1 + 4} y={y(pi) - 6} fontSize={13} fontWeight="700" fill={colors.text} fontFamily={svgFont}>1</SvgText>
      <SvgText x={x2 - 13} y={y(ci) - 5} fontSize={13} fontWeight="700" fill={colors.text} fontFamily={svgFont}>∞</SvgText>
    </Svg>
  );
}

const useSt = makeStyles((colors) => ({
  window: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, overflow: "hidden", backgroundColor: colors.card },
  title: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.well },
  titleText: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 6, padding: 8, borderBottomWidth: 1, borderColor: colors.border },
  objects: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, padding: 8, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  group: { color: colors.subtle, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  main: { padding: 10, gap: 10 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  objName: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "800" },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  empty: { color: colors.subtle, fontSize: 14.5 },
  said: { color: colors.text, fontSize: 14.5, lineHeight: 20, padding: 10, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.well },
  saidBad: { color: colors.dangerFg, backgroundColor: colors.dangerBg },
  cell: { minHeight: 42, paddingHorizontal: 8, fontSize: 15, color: colors.text },
  cellBad: { backgroundColor: colors.dangerBg, color: colors.dangerFg, borderWidth: 1.5, borderColor: colors.danger, borderRadius: 6 },
  boxed: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 8, backgroundColor: colors.input },
  picker: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, paddingHorizontal: 10, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 8, backgroundColor: colors.card },
  pickerText: { flex: 1, color: colors.text, fontSize: 14.5 },
  tick: { width: 44, height: 42, alignItems: "center", justifyContent: "center" },
  field: { gap: 6, padding: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.card },
  fieldNew: { backgroundColor: colors.well },
  fieldRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  keyBtn: { width: 40, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  keyOn: { backgroundColor: colors.goldSoft },
  sheet: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 8 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderColor: colors.border },
  newRow: { backgroundColor: colors.well },
  sel: { width: 40, minHeight: 42, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  selText: { textAlign: "center", textAlignVertical: "center", color: colors.subtle, fontSize: 12.5, fontWeight: "700", lineHeight: 42 },
  headCell: { width: CELL_W, minHeight: 40, justifyContent: "center", paddingHorizontal: 8, backgroundColor: colors.well, borderRightWidth: 1, borderColor: colors.border },
  headOn: { backgroundColor: colors.primarySoft },
  headText: { color: colors.text, fontWeight: "700", fontSize: 13.5 },
  dataCell: { width: CELL_W, minHeight: 42, justifyContent: "center", borderRightWidth: 1, borderColor: colors.border },
  auto: { paddingHorizontal: 8, color: colors.muted, fontSize: 15 },
  out: { paddingHorizontal: 8, color: colors.text, fontSize: 15 },
  on: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.primarySoft, color: colors.primary, fontWeight: "700", fontSize: 13.5 },
  count: { color: colors.subtle, fontSize: 13.5, lineHeight: 19 },
  form: { gap: 10, padding: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, backgroundColor: colors.well },
  flabel: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15 },
  qlabels: { gap: 6, paddingTop: 0 },
  qlabel: { height: 42, lineHeight: 42, color: colors.muted, fontWeight: "700", fontSize: 13.5 },
  qcol: { gap: 6 },
  qshow: { height: 42, alignItems: "flex-start", justifyContent: "center" },
  sql: { minHeight: 150, padding: 12, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, fontFamily: "monospace", fontSize: 15, color: colors.text, textAlignVertical: "top", backgroundColor: colors.input },
  relForm: { gap: 6, padding: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong, borderRadius: 12 },
}));
