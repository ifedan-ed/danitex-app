// What the reader has from the school's own library, and a parent's
// children (GET /school/book-loans/mine): what is out first, then what went
// back, by the page.
import { useState } from "react";
import { Text, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { SchoolBookLoan } from "@/api/school";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Empty, ErrorBox, Loading, Note } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";
import { shortDate } from "./calendar";
import { naira } from "./fees";
import { errText } from "./hooks";
import { fineText, loanBadge } from "./schoolBooks";

export function MyLibraryBooks() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["school", "books", "mine", page], queryFn: () => api.get("/api/v1/school/book-loans/mine", { query: { page } }), placeholderData: keepPreviousData });
  const loans = q.data?.loans ?? [];
  return (
    <Screen title="My library books" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && !q.data.total ? <Empty icon="book" title="No library books" text="Books borrowed from the school library show here." /> : null}
      {q.data && q.data.fines_owed_kobo > 0 ? <Note text={`${naira(q.data.fines_owed_kobo)} in fines to pay at the school library.`} style={{ marginHorizontal: gutter, marginBottom: 12 }} /> : null}
      {loans.map((l) => <LoanCard key={l.id} loan={l} who={l.yours ? "" : l.borrower} />)}
      {q.data ? <Pages page={page} total={q.data.total} size={q.data.page_size} onPage={setPage} /> : null}
    </Screen>
  );
}

/** One loan: the book, who has it, and when it is due. */
export function LoanCard({ loan: l, who, children }: { loan: SchoolBookLoan; who: string; children?: React.ReactNode }) {
  const st = useSt();
  const [label, tone] = loanBadge(l);
  return (
    <Card style={{ marginHorizontal: gutter, marginBottom: 10, gap: 4 }} testID={`loan-${l.id}`}>
      <View style={st.top}>
        <Text style={st.title}>{l.title}</Text>
        <Badge label={label} tone={tone} />
      </View>
      {who ? <Text style={st.meta}>{who}</Text> : null}
      <Text style={st.meta}>{[l.status === "out" ? `Due ${shortDate(l.due_on)}` : shortDate(l.ended_on), `No. ${l.code}`].join(" · ")}</Text>
      {fineText(l) ? <Text style={st.meta}>{fineText(l)}</Text> : null}
      {children}
    </Card>
  );
}

/** Previous and Next under a long list; nothing when it fits a page. */
export function Pages({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (p: number) => void }) {
  const st = useSt();
  const last = Math.max(1, Math.ceil(total / size));
  if (last === 1) return null;
  return (
    <View style={st.pages}>
      <Button small label="Previous" disabled={page <= 1} onPress={() => onPage(page - 1)} testID="page-previous" />
      <Text style={st.meta}>{`Page ${page} of ${last}`}</Text>
      <Button small label="Next" disabled={page >= last} onPress={() => onPage(page + 1)} testID="page-next" />
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  title: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  meta: { color: colors.muted, fontSize: 14 },
  pages: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: gutter, marginTop: 6, marginBottom: 14 },
}));
