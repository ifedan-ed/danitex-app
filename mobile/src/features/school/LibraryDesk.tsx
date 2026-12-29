// The school library's desk on a phone (docs/school-library.md), for its
// librarians and the school's admins. The camera reads barcodes one after
// another (or numbers are typed): the person once and then every scan lends,
// or every scan takes back, or every scan adds a copy to the library, its
// title found by itself. Overdue lists what is late. Fines, labels and
// settings are on the website.
import { useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { SchoolBookBorrower, SchoolBookDetail, SchoolBookLoan } from "@/api/school";
import { DatePicker } from "@/components/DatePicker";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, Card, Empty, ErrorBox, Group, Loading, Segmented, tap, useToast } from "@/components/ui";
import { useSchoolRoles } from "@/lib/roles";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { shortDate, today } from "./calendar";
import { naira } from "./fees";
import { errText } from "./hooks";
import { LoanCard, Pages } from "./MyLibraryBooks";
import { BOOK_BARCODES, inDays } from "./schoolBooks";

type Found = SchoolBookDetail & { copy_id: number | null };
type Tab = "lend" | "back" | "add" | "overdue";

export function LibraryDesk() {
  const roles = useSchoolRoles();
  const [tab, setTab] = useState<Tab>("lend");
  const may = roles.held.office || roles.held.librarian;
  return (
    <Screen title="School library">
      {!roles.ready ? <Loading /> : !may ? <Empty icon="book" title="The librarian only" text="The school's librarian and its admins keep the library." /> : (
        <>
          <View style={{ marginHorizontal: gutter, marginBottom: 14 }}>
            <Segmented value={tab} onChange={setTab} options={[["lend", "Lend"], ["back", "Take back"], ["add", "Add"], ["overdue", "Overdue"]]} />
          </View>
          {tab === "lend" ? <Lending /> : tab === "back" ? <TakingBack /> : tab === "add" ? <Adding /> : <Overdue />}
        </>
      )}
    </Screen>
  );
}

const findBook = (code: string) => api.get("/api/v1/school/book-desk/find", { query: { code } }) as Promise<Found>;
const findPeople = async (q: string) => (await api.get("/api/v1/school/book-desk/borrowers", { query: { q } })) ?? [];
const sameNumber = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The loans a scan is about: the copy's own or, by the ISBN, every one of the book. */
const outOf = (f: Found) => (f.copies ?? []).filter((c) => f.copy_id === null || c.id === f.copy_id).flatMap((c) => (c.loan ? [c.loan] : []));

/** Scans done one after another, so none is lost however fast they come. */
function useScans(handle: (code: string) => Promise<void>, setError: (e: string) => void) {
  const last = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(handle);
  const [waiting, setWaiting] = useState(0);
  useEffect(() => { latest.current = handle; });
  const scan = (code: string) => {
    setWaiting((n) => n + 1);
    last.current = last.current.then(async () => {
      setError("");
      try { await latest.current(code); } catch (e) { setError(errText(e)); }
    }).finally(() => setWaiting((n) => n - 1));
  };
  return { scan, busy: waiting > 0 };
}

const useRefresh = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["school", "books"] });
};

/** The person once, then every scan lends them a book. */
function Lending() {
  const st = useSt();
  const refresh = useRefresh();
  const toast = useToast();
  const settings = useBookSettings();
  const [who, setWho] = useState<SchoolBookBorrower | null>(null);
  const [due, setDue] = useState("");
  const [lent, setLent] = useState<SchoolBookLoan[]>([]);
  const [held, setHeld] = useState<Found | null>(null);
  const [error, setError] = useState("");
  const day = due || inDays(today(), settings.data?.loan_days ?? 14);
  // Who the next scan is for, at once: a card and a book scanned in one go
  // must not lend the book to the person before.
  const now = useRef<SchoolBookBorrower | null>(null);
  const choose = (b: SchoolBookBorrower | null) => { now.current = b; setWho(b); setLent([]); setHeld(null); setError(""); };
  const { scan, busy } = useScans(async (code) => {
    setHeld(null);
    const to = now.current;
    if (!to) {
      const person = (await findPeople(code)).find((b) => sameNumber(b.admission_no, code));
      if (!person) throw new Error("Nobody has that admission number. Search by name.");
      choose(person);
      return;
    }
    // A number with letters or a stroke may be the next person's card.
    const next = /^[\d\s-]+$/.test(code) ? undefined : (await findPeople(code)).find((b) => sameNumber(b.admission_no, code));
    if (next) { choose(next); return; }
    const found = await findBook(code);
    const copies = found.copies ?? [];
    const one = copies.find((c) => c.id === found.copy_id);
    if (one ? one.status === "in_use" && !one.loan : copies.some((c) => c.status === "in_use" && !c.loan)) {
      const l = await api.post("/api/v1/school/book-loans", {
        ...(to.student_id ? { student_id: to.student_id } : { user_id: to.user_id ?? 0 }),
        ...(one ? { copy_id: one.id } : { book_id: found.book.id }), ...(due ? { due_on: due } : {}),
      });
      setLent((list) => [l, ...list]);
      refresh();
    } else if (outOf(found).length) setHeld(found);
    else throw new Error(one ? `This copy is marked ${one.status}.` : `There is no copy of ${found.book.title} to lend.`);
  }, setError);
  const undo = useMutation({
    mutationFn: (l: SchoolBookLoan) => api.post("/api/v1/school/book-loans/{id}/return", undefined, { params: { id: l.id } }),
    onSuccess: (_l, was) => { setLent((list) => list.filter((x) => x.id !== was.id)); refresh(); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  if (!who) {
    return (
      <View style={{ marginHorizontal: gutter, gap: 12 }}>
        <BorrowerSearch onPick={choose} />
        <ScanBox key="card" label="Scan their card" placeholder="Or type their admission number" name="Admission number" busy={busy} error={error} onCode={scan} once />
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <View style={{ marginHorizontal: gutter, gap: 12 }}>
        <Card style={{ gap: 10 }}>
          <View style={st.who}>
            <View style={{ flex: 1 }}>
              <Text style={st.title}>{who.name}</Text>
              <Text style={st.meta}>{[who.class, who.admission_no].filter(Boolean).join(" · ")}</Text>
            </View>
            <Button small label="Next person" onPress={() => choose(null)} testID="desk-next" />
          </View>
          <DatePicker label="Due back" value={day} min={today()} onChange={setDue} testID="desk-due" />
        </Card>
        <ScanBox key="books" label="Scan their books" placeholder="Or type a number or ISBN" name="Book number or ISBN" busy={busy} error={error} onCode={scan} />
        {held ? <Text style={st.meta}>{`${held.book.title} is out already.`}</Text> : null}
      </View>
      {held ? outOf(held).map((l) => <DeskLoan key={l.id} loan={l} onDone={() => setHeld(null)} />) : null}
      {lent.map((l) => (
        <Card key={l.id} style={{ marginHorizontal: gutter }}>
          <View style={st.who}>
            <View style={{ flex: 1 }}>
              <Text style={st.name}>{l.title}</Text>
              <Text style={st.meta}>{`No. ${l.code} · due ${shortDate(l.due_on)}`}</Text>
            </View>
            <Button small label="Undo" disabled={undo.isPending} onPress={() => undo.mutate(l)} testID={`desk-undo-${l.id}`} />
          </View>
        </Card>
      ))}
    </View>
  );
}

/** Every scan is a book back. Only an ISBN several people have asks who. */
function TakingBack() {
  const st = useSt();
  const refresh = useRefresh();
  const [back, setBack] = useState<SchoolBookLoan[]>([]);
  const [held, setHeld] = useState<Found | null>(null);
  const [error, setError] = useState("");
  const { scan, busy } = useScans(async (code) => {
    setHeld(null);
    const found = await findBook(code);
    const [loan, ...more] = outOf(found);
    if (!loan) throw new Error(`${found.book.title} is not lent out.`);
    if (more.length) { setHeld(found); return; }
    const l = await api.post("/api/v1/school/book-loans/{id}/return", undefined, { params: { id: loan.id } });
    setBack((list) => [l, ...list]);
    refresh();
  }, setError);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ marginHorizontal: gutter, gap: 12 }}>
        <ScanBox label="Scan the books" placeholder="Or type a number or ISBN" name="Book number or ISBN" busy={busy} error={error} onCode={scan} />
        {held ? <Text style={st.meta}>{`Who brought ${held.book.title} back?`}</Text> : null}
      </View>
      {held ? outOf(held).map((l) => <DeskLoan key={l.id} loan={l} onDone={() => setHeld(null)} />) : null}
      {back.map((l) => <LoanCard key={l.id} loan={l} who={[l.borrower, l.class].filter(Boolean).join(" · ")} />)}
    </View>
  );
}

// A book scanned in now, with the copies put in, and one that waits for its title.
interface Added { isbn: string; detail: SchoolBookDetail; isNew: boolean; copies: number[] }
interface Unknown { isbn: string; number: number }
const without = <T extends { isbn: string }>(list: T[], isbn: string) => list.filter((x) => x.isbn !== isbn);

/** Every scan of a cover is one more copy; the title comes by itself. */
function Adding() {
  const st = useSt();
  const refresh = useRefresh();
  const [books, setBooks] = useState<Added[]>([]);
  const [unknown, setUnknown] = useState<Unknown[]>([]);
  const [error, setError] = useState("");
  const take = async (body: { isbn: string; title?: string; author?: string; number?: number }) => {
    const r = await api.post("/api/v1/school/book-desk/scan-in", { number: 1, ...body });
    const detail = r.detail;
    if (!detail) {
      setUnknown((list) => [{ isbn: r.isbn, number: (list.find((u) => u.isbn === r.isbn)?.number ?? 0) + 1 }, ...without(list, r.isbn)]);
      return;
    }
    const ids = (detail.copies ?? []).filter((c) => (r.added ?? []).includes(c.code)).map((c) => c.id);
    setUnknown((list) => without(list, r.isbn));
    setBooks((list) => {
      const was = list.find((b) => b.isbn === r.isbn);
      return [{ isbn: r.isbn, detail, isNew: was?.isNew ?? r.result === "new", copies: [...(was?.copies ?? []), ...ids] }, ...without(list, r.isbn)];
    });
    refresh();
  };
  const { scan, busy } = useScans((code) => take({ isbn: code }), setError);
  const total = books.reduce((n, b) => n + b.copies.length, 0);
  return (
    <View style={{ marginHorizontal: gutter, gap: 12 }}>
      <ScanBox label="Scan every copy" placeholder="Or type the ISBN" name="ISBN" busy={busy} error={error} onCode={scan} />
      {total ? <Text style={st.meta} testID="added-total">{`${total} ${total === 1 ? "copy" : "copies"} added now`}</Text> : null}
      {unknown.map((u) => <NeedsTitle key={u.isbn} book={u} onAdd={(title, author) => take({ isbn: u.isbn, title, author, number: u.number })} onRemove={() => setUnknown((l) => without(l, u.isbn))} />)}
      {books.map((b) => (
        <AddedBook key={b.isbn} book={b} onChange={(next) => { setBooks((l) => (next ? l.map((x) => (x.isbn === b.isbn ? next : x)) : without(l, b.isbn))); refresh(); }} />
      ))}
    </View>
  );
}

function NeedsTitle({ book, onAdd, onRemove }: { book: Unknown; onAdd: (title: string, author: string) => Promise<void>; onRemove: () => void }) {
  const st = useSt();
  const colors = useColors();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const add = useMutation({ mutationFn: () => onAdd(title.trim(), author.trim()), onError: (e) => toast(errText(e), { error: true }) });
  return (
    <Card style={{ gap: 10 }}>
      <Text style={st.name}>What is this book called?</Text>
      <Text style={st.meta}>{`${book.isbn} · ${book.number} scanned`}</Text>
      <View style={st.box}><TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={colors.subtle} style={st.input} accessibilityLabel="Title" testID={`title-${book.isbn}`} /></View>
      <View style={st.box}><TextInput value={author} onChangeText={setAuthor} placeholder="Author (optional)" placeholderTextColor={colors.subtle} style={st.input} accessibilityLabel="Author" /></View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button small kind="primary" label="Add" disabled={!title.trim()} busy={add.isPending} onPress={() => add.mutate()} testID={`add-${book.isbn}`} />
        <Button small label="Leave out" onPress={onRemove} />
      </View>
    </Card>
  );
}

/** A book put in now: more copies typed for a class set, or all of it undone. */
function AddedBook({ book, onChange }: { book: Added; onChange: (next: Added | null) => void }) {
  const st = useSt();
  const colors = useColors();
  const toast = useToast();
  const { book: b } = book.detail;
  const [typed, setTyped] = useState("");
  const more = Math.min(100, parseInt(typed, 10) || 0);
  const act = useMutation({
    mutationFn: async (n: number): Promise<Added | null> => {
      if (n > 0) {
        const detail = await api.post("/api/v1/school/books/{id}/copies", { number: n }, { params: { id: b.id } });
        const had = new Set((book.detail.copies ?? []).map((c) => c.id));
        return { ...book, detail, copies: [...book.copies, ...(detail.copies ?? []).filter((c) => !had.has(c.id)).map((c) => c.id)] };
      }
      if (book.isNew) await api.del("/api/v1/school/books/{id}", { params: { id: b.id } });
      else for (const id of book.copies) await api.del("/api/v1/school/book-copies/{id}", { params: { id } });
      return null;
    },
    onSuccess: (next) => { setTyped(""); onChange(next); },
    onError: (e) => toast(errText(e), { error: true }),
  });
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Text style={st.name}>{b.title}</Text>
        <Text style={st.meta}>{[b.author, `${book.copies.length} added now`, `${b.copies} in the library`].filter(Boolean).join(" · ")}</Text>
      </View>
      <View style={st.who}>
        <View style={[st.box, { flex: 1 }]}>
          <TextInput value={typed} onChangeText={(t) => setTyped(t.replace(/\D/g, "").slice(0, 3))} placeholder="More copies" placeholderTextColor={colors.subtle} keyboardType="number-pad"
            style={st.input} accessibilityLabel={`More copies of ${b.title}`} testID={`more-${book.isbn}`} />
        </View>
        <Button small label="Add" disabled={!more} busy={act.isPending} onPress={() => act.mutate(more)} testID={`more-add-${book.isbn}`} />
        <Button small label="Undo" disabled={act.isPending} onPress={() => act.mutate(0)} testID={`undo-${book.isbn}`} />
      </View>
    </Card>
  );
}

/** What the camera reads or is typed. The camera stays open for the next
 * one, unless once. */
function ScanBox({ label, placeholder, name, busy, error, onCode, once }: {
  label: string; placeholder: string; name: string; busy: boolean; error: string; onCode: (code: string) => void; once?: boolean;
}) {
  const st = useSt();
  const colors = useColors();
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  const enter = () => { if (code.trim()) { onCode(code.trim()); setCode(""); } };
  return (
    <View style={{ gap: 12 }}>
      {camera ? <Scanner onCode={(c) => { if (once) setCamera(false); onCode(c); }} onClose={() => setCamera(false)} />
        : <Button kind="primary" icon="camera" label={label} onPress={() => setCamera(true)} testID="desk-scan" />}
      <View style={st.box}>
        <TextInput value={code} onChangeText={setCode} onSubmitEditing={enter} submitBehavior="submit" placeholder={placeholder} placeholderTextColor={colors.subtle}
          autoCorrect={false} autoCapitalize="characters" returnKeyType="done" style={st.input} accessibilityLabel={name} testID="desk-code" />
        <Button small label="Enter" disabled={!code.trim()} busy={busy} onPress={enter} testID="desk-find" />
      </View>
      {error ? <ErrorBox message={error} /> : null}
    </View>
  );
}

// The camera calls back many times for one barcode. The same one counts
// again once it has been out of the picture this long: the next copy.
const AWAY_MS = 1000;

function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const st = useSt();
  const [perm, ask] = useCameraPermissions();
  const last = useRef({ code: "", at: 0 });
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
  const read = (code: string) => {
    if (!code) return;
    const now = Date.now();
    const again = code === last.current.code && now - last.current.at < AWAY_MS;
    last.current = { code, at: now };
    if (!again) { tap(); onCode(code); }
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={st.camera}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: [...BOOK_BARCODES] }} onBarcodeScanned={(r) => read(r.data)} />
      </View>
      <Button label="Close the camera" onPress={onClose} />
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
