// The school library's desk on a phone (docs/school-library.md), for its
// librarians and the school's admins: the camera reads a book's barcode (or
// its number is typed), and the screen offers what can be done with it,
// lending it to a student or a member of staff, taking it back or renewing
// it. Overdue lists what is late. Adding books, fines and settings are on the
// website.
import { useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { SchoolBookBorrower, SchoolBookDetail, SchoolBookLoan } from "@/api/school";
import { DatePicker } from "@/components/DatePicker";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, Card, Empty, ErrorBox, Group, Loading, Note, Segmented, tap, useToast } from "@/components/ui";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { shortDate, today } from "./calendar";
import { naira } from "./fees";
import { errText } from "./hooks";
import { LoanCard, Pages } from "./MyLibraryBooks";
import { BOOK_BARCODES, inDays } from "./schoolBooks";

type Found = SchoolBookDetail & { copy_id: number | null };

export function LibraryDesk() {
  const roles = useSchoolRoles();
  const [tab, setTab] = useState<"lend" | "overdue">("lend");
  const may = roles.held.office || roles.held.librarian;
  return (
    <Screen title="School library">
      {!roles.ready ? <Loading /> : !may ? <Empty icon="book" title="The librarian only" text="The school's librarian and its admins keep the library." /> : (
        <>
          <View style={{ marginHorizontal: gutter, marginBottom: 14 }}>
            <Segmented value={tab} onChange={setTab} options={[["lend", "Lend and return"], ["overdue", "Overdue"]]} />
          </View>
          {tab === "lend" ? <Lending /> : <Overdue />}
        </>
      )}
    </Screen>
  );
}

function Lending() {
  const st = useSt();
  const colors = useColors();
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  // The borrower stays chosen, so several books go to one person.
  const [who, setWho] = useState<SchoolBookBorrower | null>(null);
  const find = useMutation({ mutationFn: (c: string) => api.get("/api/v1/school/book-desk/find", { query: { code: c } }) as Promise<Found> });
  const look = (c: string) => { if (c.trim()) { setCamera(false); setCode(""); find.mutate(c.trim()); } };
  return (
    <View style={{ marginHorizontal: gutter, gap: 12 }}>
      {camera ? <Scanner onCode={look} onClose={() => setCamera(false)} /> : <Button kind="primary" icon="camera" label="Scan a book" onPress={() => setCamera(true)} testID="desk-scan" />}
      <View style={st.box}>
        <TextInput value={code} onChangeText={setCode} onSubmitEditing={() => look(code)} placeholder="Or type its number or ISBN" placeholderTextColor={colors.subtle}
          autoCorrect={false} autoCapitalize="characters" returnKeyType="search" style={st.input} accessibilityLabel="Book number or ISBN" testID="desk-code" />
        <Button small label="Find" disabled={!code.trim()} busy={find.isPending} onPress={() => look(code)} testID="desk-find" />
      </View>
      {find.error ? <ErrorBox message={errText(find.error)} /> : null}
      {find.data ? <FoundBook key={`${find.data.book.id}-${find.data.copy_id}`} found={find.data} who={who} setWho={setWho} onDone={() => find.reset()} /> : null}
      {!find.data && who ? (
        <View style={st.who}>
          <Text style={[st.meta, { flex: 1 }]}>{`Lending to ${who.name}. Scan the next book.`}</Text>
          <Button small label="Change" onPress={() => setWho(null)} />
        </View>
      ) : null}
    </View>
  );
}

/** The camera, until it reads one code. */
function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const st = useSt();
  const [perm, ask] = useCameraPermissions();
  // The camera calls back several times for one barcode.
  const read = useRef(false);
  if (!perm) return <Loading />;
  if (!perm.granted) {
    return (
      <Card style={{ gap: 10 }}>
        <Text style={st.title}>Use the camera</Text>
        {perm.canAskAgain ? <Button kind="primary" icon="camera" label="Allow the camera" onPress={() => ask()} />
          : <><Text style={st.meta}>The camera is off for danitex. Turn it on in the phone&apos;s Settings.</Text><Button icon="gear" label="Open Settings" onPress={() => Linking.openSettings()} /></>}
      </Card>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={st.camera}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: [...BOOK_BARCODES] }}
          onBarcodeScanned={(r) => { if (!read.current && r.data) { read.current = true; tap(); onCode(r.data); } }} />
      </View>
      <Button label="Close the camera" onPress={onClose} />
    </View>
  );
}

function FoundBook({ found, who, setWho, onDone }: { found: Found; who: SchoolBookBorrower | null; setWho: (b: SchoolBookBorrower | null) => void; onDone: () => void }) {
  const st = useSt();
  const { book } = found;
  const copies = found.copies ?? [];
  const one = copies.find((c) => c.id === found.copy_id);
  const out = (one ? [one] : copies).flatMap((c) => (c.loan ? [c.loan] : []));
  const free = one ? one.status === "in_use" && !one.loan : copies.some((c) => c.status === "in_use" && !c.loan);
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 10 }}>
        <View style={{ gap: 2 }}>
          <Text style={st.title}>{book.title}</Text>
          <Text style={st.meta}>{[book.author, one ? `No. ${one.code}` : `${book.copies - book.lent} of ${book.copies} in`, book.shelf && `Shelf ${book.shelf}`].filter(Boolean).join(" · ")}</Text>
        </View>
        {one && one.status !== "in_use" ? <Note tone="warn" text={`This copy is marked ${one.status}.`} /> : null}
        {!one && !free && !out.length ? <Note tone="warn" text="No copy to lend." /> : null}
        {free ? <Lend found={found} who={who} setWho={setWho} onDone={onDone} /> : null}
      </Card>
      {out.length ? <View style={{ marginHorizontal: -gutter }}>{out.map((l) => <DeskLoan key={l.id} loan={l} onDone={onDone} />)}</View> : null}
    </View>
  );
}

function Lend({ found, who, setWho, onDone }: { found: Found; who: SchoolBookBorrower | null; setWho: (b: SchoolBookBorrower | null) => void; onDone: () => void }) {
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const settings = useBookSettings();
  const [due, setDue] = useState("");
  const day = due || inDays(today(), settings.data?.loan_days ?? 14);
  const lend = useMutation({
    mutationFn: (b: SchoolBookBorrower) => api.post("/api/v1/school/book-loans", {
      ...(b.student_id ? { student_id: b.student_id } : { user_id: b.user_id ?? 0 }),
      ...(found.copy_id ? { copy_id: found.copy_id } : { book_id: found.book.id }), due_on: day,
    }),
    onSuccess: (l) => { toast(`Lent to ${l.borrower}, due ${shortDate(l.due_on)}`); onDone(); qc.invalidateQueries({ queryKey: ["school", "books"] }); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  if (!who) return <BorrowerSearch onPick={setWho} />;
  return (
    <View style={{ gap: 10 }}>
      <View style={st.who}>
        <View style={{ flex: 1 }}>
          <Text style={st.name}>{who.name}</Text>
          <Text style={st.meta}>{[who.class, who.admission_no].filter(Boolean).join(" · ")}</Text>
        </View>
        <Button small label="Change" onPress={() => setWho(null)} />
      </View>
      <DatePicker label="Due back" value={day} min={today()} onChange={setDue} testID="desk-due" />
      <Button kind="primary" label="Lend" busy={lend.isPending} onPress={() => lend.mutate(who)} testID="desk-lend" />
    </View>
  );
}

const useBookSettings = () => useQuery({ queryKey: ["school", "books", "settings"], queryFn: () => api.get("/api/v1/school/book-settings"), staleTime: 10 * 60_000 });

/** A loan at the desk: take it back or renew it. */
function DeskLoan({ loan: l, onDone }: { loan: SchoolBookLoan; onDone?: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const settings = useBookSettings();
  const act = useMutation({
    mutationFn: (what: "return" | "renew") => (what === "return"
      ? api.post("/api/v1/school/book-loans/{id}/return", undefined, { params: { id: l.id } })
      : api.post("/api/v1/school/book-loans/{id}/renew", { due_on: inDays(today(), settings.data?.loan_days ?? 14) }, { params: { id: l.id } })),
    onSuccess: (r, what) => {
      toast(what === "renew" ? `Renewed until ${shortDate(r.due_on)}` : r.fine_status === "owed" ? `Back. Fine to pay: ${naira(r.fine_kobo)}` : `${r.title} is back`);
      onDone?.();
      qc.invalidateQueries({ queryKey: ["school", "books"] });
    },
    onError: (e) => toast(errText(e), { error: true }),
  });
  return (
    <LoanCard loan={l} who={[l.borrower, l.class].filter(Boolean).join(" · ")}>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
        <Button small kind="primary" label="Take back" busy={act.isPending} onPress={() => act.mutate("return")} testID={`desk-return-${l.id}`} />
        <Button small label="Renew" disabled={act.isPending} onPress={() => act.mutate("renew")} testID={`desk-renew-${l.id}`} />
      </View>
    </LoanCard>
  );
}

/** What is late, searched by name or book, by the page. */
function Overdue() {
  const [typed, setTyped] = useState("");
  const term = usePause(typed);
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["school", "books", "overdue", term, page],
    queryFn: () => api.get("/api/v1/school/book-loans", { query: { state: "overdue", q: term, page } }), placeholderData: keepPreviousData,
  });
  return (
    <View>
      <View style={{ marginHorizontal: gutter, marginBottom: 12 }}>
        <SearchBox value={typed} onChange={(v) => { setTyped(v); setPage(1); }} label="Search what is overdue" placeholder="Name or book" testID="overdue-search" />
      </View>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && !q.data.total ? <Empty icon="book" title={term ? "Nothing found" : "Nothing overdue"} /> : null}
      {(q.data?.loans ?? []).map((l) => <DeskLoan key={l.id} loan={l} />)}
      {q.data ? <Pages page={page} total={q.data.total} size={q.data.page_size} onPage={setPage} /> : null}
    </View>
  );
}

/** Finding who is borrowing: a student or a member of staff. */
function BorrowerSearch({ onPick }: { onPick: (b: SchoolBookBorrower) => void }) {
  const st = useSt();
  const colors = useColors();
  const [typed, setTyped] = useState("");
  const term = usePause(typed);
  const q = useQuery({
    queryKey: ["school", "books", "borrowers", term], queryFn: () => api.get("/api/v1/school/book-desk/borrowers", { query: { q: term } }),
    enabled: term !== "", placeholderData: keepPreviousData,
  });
  const found = term ? q.data ?? [] : [];
  return (
    <View style={{ gap: 8 }}>
      <SearchBox value={typed} onChange={setTyped} label="Who is borrowing it?" placeholder="Student or staff" testID="borrower-search" />
      {term && q.isPending ? <Loading /> : null}
      {term && q.error ? <Text style={st.meta}>{errText(q.error)}</Text> : null}
      {term && q.isSuccess && !found.length ? <Text style={st.meta}>{`Nobody matches “${term}”.`}</Text> : null}
      {found.length ? (
        <Group style={{ marginHorizontal: 0 }}>
          {found.map((b, i) => (
            <Pressable key={b.student_id ? `s${b.student_id}` : `u${b.user_id}`} onPress={() => { tap(); onPick(b); }} accessibilityRole="button" testID={b.student_id ? `borrower-s${b.student_id}` : `borrower-u${b.user_id}`}
              style={({ pressed }) => [st.row, i < found.length - 1 && st.line, pressed && { backgroundColor: colors.well }]}>
              <Text style={st.name}>{b.name}</Text>
              <Text style={st.meta}>{[b.class, b.admission_no].filter(Boolean).join(" · ")}</Text>
            </Pressable>
          ))}
        </Group>
      ) : null}
    </View>
  );
}

function SearchBox({ value, onChange, label, placeholder, testID }: { value: string; onChange: (v: string) => void; label: string; placeholder: string; testID: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={st.box}>
      <Icon name="search" size={18} color={colors.subtle} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.subtle} autoCorrect={false} autoCapitalize="none"
        returnKeyType="search" style={st.input} accessibilityLabel={label} testID={testID} />
      {value ? <Pressable onPress={() => onChange("")} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear"><Icon name="x" size={18} color={colors.subtle} /></Pressable> : null}
    </View>
  );
}

/** What was typed, once the typing pauses: one request, not one a letter. */
function usePause(typed: string): string {
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);
  return term;
}

// The box's own border shows where the typing goes; the browser's focus
// ring on the web build drew a second box inside it.
const noRing = (Platform.OS === "web" ? { outlineStyle: "none" } : {}) as object;

const useSt = makeStyles((colors) => ({
  box: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 12, height: 48, backgroundColor: colors.input },
  input: { flex: 1, fontSize: 16, color: colors.text, height: 46, ...noRing },
  // Black before the camera's picture arrives, in both schemes, as a camera is.
  camera: { width: "100%", aspectRatio: 4 / 3, borderRadius: 18, overflow: "hidden", backgroundColor: "#000" },
  who: { flexDirection: "row", alignItems: "center", gap: 10 },
  row: { paddingHorizontal: 14, paddingVertical: 10, minHeight: 54 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  meta: { color: colors.muted, fontSize: 14 },
}));
