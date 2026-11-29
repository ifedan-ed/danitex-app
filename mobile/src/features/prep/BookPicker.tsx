// The one book (set) picker of Prep, in the app: the website's
// (web/src/prep/BookPicker.tsx), laid out as the builder's other sheets.
// Practice chooses the sets it is dealt from (set_ids); a mock or a CBT
// paper the set texts it adds (include_set_ids). A search by title or
// author at the top, the chosen books under it as chips that come off with
// a tap, then the books grouped as the syllabus groups them, a tick box and
// a question count each, the small ones folded. The rules are books.ts,
// the website's own copied. docs/prep.md#sets.
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { Button, Chip, tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { CheckRow, PickRow, SearchBox } from "./BuilderParts";
import { bookTitle, chosenBooks, findBooks, foldTitle, maxBooks, placeOf, shelve, toggleBook, type Book, type Shelf } from "./books";

export interface BookPickerProps {
  books: readonly Book[];
  chosen: readonly number[];
  onChange: (next: number[]) => void;
  /** Subject names by id: a book's prefix goes inside its own subject, and a
   * paper of several subjects (CBT) heads each subject's books. */
  subjects: ReadonlyMap<number, string>;
  /** The subjects' order on the paper. */
  subjectOrder?: readonly number[];
  /** Practice: "General practice" heads the list, ticked while no book is. */
  general?: boolean;
}

export function BookPicker({ books, chosen, onChange, subjects, subjectOrder, general }: BookPickerProps) {
  const colors = useColors();
  const st = useSt();
  const [query, setQuery] = useState("");
  const [unfolded, setUnfolded] = useState(false);
  const shelves = useMemo(() => shelve(books, subjects, subjectOrder), [books, subjects, subjectOrder]);
  const found = useMemo(() => findBooks(books, query), [books, query]);
  const picked = chosenBooks(chosen, books);
  const full = picked.length >= maxBooks;
  const title = (b: Book) => bookTitle(b.name, subjects.get(b.subject_id));
  const searching = query.trim().length >= 2;

  // A tick box; at twenty, the ones not ticked do nothing (the API takes
  // twenty), and say so by fading.
  const row = (b: Book, sub?: string) => {
    const on = chosen.includes(b.id);
    const shut = !on && full;
    return (
      <View key={b.id} style={shut && { opacity: 0.4 }} pointerEvents={shut ? "none" : "auto"}>
        <CheckRow label={title(b)} sub={sub || undefined} count={b.questions} on={on} testID={`book-${b.id}`}
          onPress={() => onChange(toggleBook(chosen, b.id))} />
      </View>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <SearchBox value={query} onChange={setQuery} placeholder="Title or author" testID="books-search" />
      {picked.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}
          contentContainerStyle={st.chosen} testID="chosen-books">
          {picked.map((b) => <Chip key={b.id} label={title(b)} icon="x" on testID={`chosen-book-${b.id}`} onPress={() => onChange(chosen.filter((id) => id !== b.id))} />)}
          {full ? <Text style={st.full}>{maxBooks} at most</Text> : null}
        </ScrollView>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" testID="books-list">
        {searching ? (
          found.length ? found.map((b) => row(b, placeOf(b))) : <Text style={st.none} testID="books-none">{`Nothing matches “${query.trim()}”`}</Text>
        ) : (
          <>
            {general ? (
              <CheckRow label="General practice" on={picked.length === 0} onPress={() => onChange([])} testID="book-general" />
            ) : null}
            <Shelves shelves={shelves.shown} row={row} />
            {shelves.foldedCount ? (
              <>
                <Pressable onPress={() => { tap(); setUnfolded(!unfolded); }} style={st.fold} testID="books-fold"
                  accessibilityRole="button" accessibilityState={{ expanded: unfolded }}>
                  <Text style={st.foldText}>{foldTitle}</Text>
                  <Text style={st.foldCount}>{shelves.foldedCount}</Text>
                  <Icon name={unfolded ? "up" : "down"} size={16} color={colors.muted} />
                </Pressable>
                {unfolded ? <Shelves shelves={shelves.folded} row={row} /> : null}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

// The runs of books: a subject's name when it changes (a CBT paper), a
// heading when it changes (Drama), a subheading per run (African).
function Shelves({ shelves, row }: { shelves: readonly Shelf[]; row: (b: Book) => ReactNode }) {
  const st = useSt();
  return (
    <>
      {shelves.map((s, i) => {
        const prev = shelves[i - 1];
        const newSubject = s.subject !== null && s.subject !== prev?.subject;
        const newHead = s.head !== null && (newSubject || s.head !== prev?.head);
        return (
          <View key={s.key}>
            {newSubject ? <Text style={st.subject} accessibilityRole="header">{s.subject}</Text> : null}
            {newHead ? <Text style={st.head} accessibilityRole="header">{s.head}</Text> : null}
            {s.sub ? <Text style={[st.sub, !newHead && { paddingTop: 14 }]}>{s.sub}</Text> : null}
            {s.books.map((b) => row(b))}
          </View>
        );
      })}
    </>
  );
}

/** The picker in a tall sheet, with Reset and Done at its foot. */
export function BookSheet({ open, onClose, title, testID, ...picker }: BookPickerProps & { open: boolean; onClose: () => void; title: string; testID?: string }) {
  const n = chosenBooks(picker.chosen, picker.books).length;
  return (
    <Sheet open={open} title={title} onClose={onClose} tall testID={testID}
      footer={<>
        <Button label="Reset" onPress={() => picker.onChange([])} disabled={!n} style={{ flex: 1 }} />
        <Button kind="primary" label={n ? `Done (${n})` : "Done"} onPress={onClose} style={{ flex: 1 }} testID="books-done" />
      </>}>
      <BookPicker {...picker} />
    </Sheet>
  );
}

/** The builder's row that opens it: the first book chosen and +N. */
export function BookRow({ label, books, chosen, subjects, none, onPress, last, testID }: {
  label: string; books: readonly Book[]; chosen: readonly number[]; subjects: ReadonlyMap<number, string>; none: string;
  onPress: () => void; last?: boolean; testID?: string;
}) {
  const names = chosenBooks(chosen, books).map((b) => bookTitle(b.name, subjects.get(b.subject_id)));
  return <PickRow label={label} chosen={names} none={none} onPress={onPress} last={last} testID={testID} />;
}

const useSt = makeStyles((colors) => ({
  chosen: { gap: 8, paddingHorizontal: 14, paddingBottom: 10, alignItems: "center" },
  full: { color: colors.subtle, fontSize: 12.5 },
  none: { color: colors.muted, fontSize: 14.5, padding: 14 },
  subject: { color: colors.text, fontSize: 17, fontWeight: "800", paddingHorizontal: 14, paddingTop: 22, paddingBottom: 2 },
  // As the website's: quiet capitals for the group, a plainer line for its half.
  head: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", paddingHorizontal: 14, paddingTop: 22, paddingBottom: 2 },
  sub: { color: colors.muted, fontSize: 14, fontWeight: "700", paddingHorizontal: 14, paddingTop: 6, paddingBottom: 4 },
  fold: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, paddingHorizontal: 14, marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  foldText: { color: colors.text, fontSize: 15, fontWeight: "700" },
  foldCount: { flex: 1, color: colors.subtle, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
}));
