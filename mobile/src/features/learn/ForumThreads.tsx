// A page of forum threads with its four orders, its count and its pages:
// the website's ThreadsPanel (web/src/forum/BoardPage.tsx), shared by a
// board and a study group as there, so a group's discussion sorts and pages
// exactly as a board's does instead of stopping at its first page.
import { useState, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";

import type { ForumThreadSummary } from "@/api/learn";
import { Button, Chip, Empty, ErrorBox, Loading, useText } from "@/components/ui";
import { ThreadCard } from "./ForumParts";

export type ForumSort = "active" | "new" | "top" | "unanswered";
export const FORUM_SORTS: [ForumSort, string][] = [["active", "Active"], ["new", "New"], ["top", "Top"], ["unanswered", "Unanswered"]];

/** The order and page a list is on; a new order starts at page 1. */
export function useThreadPlace() {
  const [sort, setSort] = useState<ForumSort>("active");
  const [page, setPage] = useState(1);
  return { sort, page, setPage, sortBy: (s: ForumSort) => { setSort(s); setPage(1); } };
}

/** "12 threads", or "3 unanswered questions" under that order (the website's words). */
export function threadCount(total: number, sort: ForumSort): string {
  const noun = sort === "unanswered" ? "unanswered question" : "thread";
  return `${total.toLocaleString("en-GB")} ${noun}${total === 1 ? "" : "s"}`;
}

/** The number of pages a list has, never fewer than one. */
export function pagesOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

type List = { threads?: ForumThreadSummary[] | null; total: number; page_size: number };

export function ForumThreads({ list, pending, error, onRetry, place, emptyText }: {
  list: List | undefined; pending: boolean; error: Error | null; onRetry: () => void;
  place: ReturnType<typeof useThreadPlace>;
  /** Under "No threads yet", e.g. "Start the first one." where this person may. */
  emptyText?: string;
}) {
  const text = useText();
  const { sort, page, setPage, sortBy } = place;
  const threads = list?.threads ?? [];
  const pages = list ? pagesOf(list.total, list.page_size) : 1;
  let body: ReactNode;
  if (pending && !list) body = <Loading />;
  else if (error && !list) body = <ErrorBox message={error.message} onRetry={onRetry} />;
  else if (threads.length === 0) {
    body = sort === "unanswered"
      ? <Empty icon="check" title="Every question here has an answer" />
      : <Empty icon="forum" title="No threads yet" text={emptyText} />;
  } else body = threads.map((t) => <ThreadCard key={t.id} t={t} />);
  return (
    <View style={{ gap: 12 }}>
      {/* Four orders: chips that scroll rather than a segmented bar that
          would squeeze "Unanswered" on a small phone. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FORUM_SORTS.map(([v, label]) => <Chip key={v} label={label} on={sort === v} onPress={() => sortBy(v)} testID={`sort-${v}`} />)}
      </ScrollView>
      {list ? <Text style={text.small} testID="thread-count">{threadCount(list.total, sort)}</Text> : null}
      {body}
      {pages > 1 ? (
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <Button small label="Newer" icon="left" disabled={page <= 1} onPress={() => setPage(page - 1)} style={{ flex: 1 }} testID="threads-newer" />
          <Text style={text.small}>{`${page} of ${pages}`}</Text>
          <Button small label="Older" disabled={page >= pages} onPress={() => setPage(page + 1)} style={{ flex: 1 }} testID="threads-older" />
        </View>
      ) : null}
    </View>
  );
}
