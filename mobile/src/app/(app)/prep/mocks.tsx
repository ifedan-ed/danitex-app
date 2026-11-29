// "Build your own mock" (the builder on Timed mock); the published mock
// papers (GET /prep/blueprints), only when there are any, each a card that
// deals a fresh paper (with any set texts chosen; "What is on it" folded
// away as on the website); then the learner's own mocks
// (GET /prep/sessions?mode=mock&kind=standard):
// In progress (carry on, with time left by the server's clock) and Finished
// (score; a tap opens the result and its review), newest first, each paged
// by before_id with Show more. The server finishes any whose time ran out
// before it lists them, so none shows open past its time. CBT papers are
// on their own screen. The same page as the website's MocksPage.
import { useState } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { Blueprint } from "@/api/prep";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Empty, ErrorBox, Group, Loading, SectionTitle, tap, useText } from "@/components/ui";
import { BookRow, BookSheet } from "@/features/prep/BookPicker";
import { useStartSession, useSubjectName } from "@/features/prep/hooks";
import { SessionRow } from "@/features/prep/SessionRow";
import { chosenOf } from "@/features/prep/startForm";
import { useFreshOnReturn } from "@/lib/useFreshOnReturn";
import { gutter, makeStyles, useColors } from "@/lib/theme";

const PAGE = 20;
type State = "open" | "finished";
const key = (state: State) => ["prep", "sessions", "mocks", state] as const;
// Back from a mock: both lists as they are now.
const RETURN_KEYS = [key("open"), key("finished")] as const;

function useMocks(state: State) {
  return useInfiniteQuery({
    queryKey: key(state),
    queryFn: ({ pageParam }) => api.get("/api/v1/prep/sessions", {
      query: { mode: "mock", kind: "standard", state, limit: PAGE, ...(pageParam ? { before_id: pageParam } : {}) },
    }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last && last.length === PAGE ? last[last.length - 1].id : undefined),
  });
}

export default function Mocks() {
  const blueprints = useQuery({ queryKey: ["prep", "blueprints"], queryFn: () => api.get("/api/v1/prep/blueprints"), staleTime: 5 * 60_000 });
  const subjectName = useSubjectName();
  const papers = (blueprints.data ?? []).filter((b) => b.status === "published");
  const open = useMocks("open");
  const finished = useMocks("finished");
  useFreshOnReturn(RETURN_KEYS);
  const error = open.error ?? finished.error;
  const none = !open.data?.pages.some((p) => p?.length) && !finished.data?.pages.some((p) => p?.length);
  const refresh = () => { blueprints.refetch(); open.refetch(); finished.refetch(); };
  return (
    <Screen title="Mock exams" refreshing={(open.isRefetching && !open.isFetchingNextPage) || (finished.isRefetching && !finished.isFetchingNextPage)} onRefresh={refresh}>
      <View style={{ paddingHorizontal: gutter }}>
        <Button label="Build your own mock" icon="sliders" onPress={() => router.push("/prep/start?mode=mock")} testID="mocks-build" />
      </View>
      {blueprints.error ? <ErrorBox message={blueprints.error.message} onRetry={() => blueprints.refetch()} /> : papers.length ? (
        <View>
          <SectionTitle title="Mock papers" />
          <View style={{ gap: 12, paddingHorizontal: gutter }}>
            {papers.map((b) => <MockCard key={b.id} blueprint={b} subject={subjectName(b.subject_id)} />)}
          </View>
        </View>
      ) : null}
      {open.isPending || finished.isPending || blueprints.isPending ? <Loading /> : error ? <ErrorBox message={error.message} onRetry={refresh} /> : none && papers.length ? null : none ? (
        <Empty icon="timer" title="No mocks yet" />
      ) : (
        <>
          <MockSection state="open" q={open} />
          <MockSection state="finished" q={finished} />
        </>
      )}
    </Screen>
  );
}

// An open mock says its time left; a finished one its score.
function MockSection({ state, q }: { state: State; q: ReturnType<typeof useMocks> }) {
  const title = state === "open" ? "In progress" : "Finished";
  const rows = (q.data?.pages ?? []).flatMap((p) => p ?? []);
  if (!rows.length) return null;
  return (
    <View>
      <SectionTitle title={title} />
      <Group>{rows.map((s, i) => <SessionRow key={s.id} s={s} last={i === rows.length - 1} timeLeft={state === "open"} />)}</Group>
      {q.hasNextPage ? (
        <View style={{ paddingHorizontal: gutter, paddingTop: 10 }}>
          <Button label="Show more" busy={q.isFetchingNextPage} onPress={() => q.fetchNextPage()} testID={`mocks-more-${state}`} />
        </View>
      ) : null}
    </View>
  );
}

// A published mock paper: its subject, size and time, what is on
// it, any set texts it may add, and Start.
function MockCard({ blueprint: b, subject }: { blueprint: Blueprint; subject: string }) {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const start = useStartSession();
  // The set texts this paper may add, none by default.
  const texts = useQuery({ queryKey: ["prep", "set-texts", "blueprint", b.id], queryFn: () => api.get("/api/v1/prep/set-texts", { query: { blueprint_id: b.id } }), staleTime: 60_000 });
  const offered = texts.data ?? [];
  const [include, setInclude] = useState<number[]>([]);
  const [booksOpen, setBooksOpen] = useState(false);
  const chosen = chosenOf(include, offered);
  const names = new Map([[b.subject_id, subject]]);
  const topics = b.topics ?? [];
  const [open, setOpen] = useState(false);
  return (
    <Card style={{ gap: 8, paddingHorizontal: 0 }}>
      <View style={{ paddingHorizontal: 14, gap: 8 }}>
        <Text style={text.h2}>{b.title}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {subject ? <Badge label={subject} tone="brand" /> : null}
          <Badge label={`${b.questions} questions`} />
          <Badge label={`${b.time_limit_minutes} minutes`} />
        </View>
        {b.description ? <Text style={text.muted}>{b.description}</Text> : null}
        {topics.length ? (
          <View>
            <Pressable onPress={() => { tap(); setOpen(!open); }} style={st.disclose} accessibilityRole="button" accessibilityState={{ expanded: open }}
              testID={`mock-topics-${b.id}`}>
              <Text style={st.discloseText}>What is on it</Text>
              <Icon name={open ? "up" : "down"} size={16} color={colors.muted} />
            </Pressable>
            {open ? topics.map((t) => (
              <View key={t.topic_id} style={st.mix}>
                <Text style={st.mixName}>{t.name}</Text>
                <Text style={st.mixCount}>{t.count}</Text>
              </View>
            )) : null}
          </View>
        ) : null}
      </View>
      {offered.length ? (
        <View style={st.books}>
          <BookRow label="Set texts" books={offered} chosen={chosen} subjects={names} none="None" onPress={() => setBooksOpen(true)} last testID={`pick-books-${b.id}`} />
          <BookSheet open={booksOpen} title="Set texts" onClose={() => setBooksOpen(false)} testID={`sheet-books-${b.id}`}
            books={offered} chosen={chosen} onChange={setInclude} subjects={names} />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 14 }}>
        <Button kind="primary" label="Start mock" icon="play" busy={start.isPending}
          onPress={() => start.mutate(chosen.length ? { mode: "mock", blueprint_id: b.id, include_set_ids: chosen } : { mode: "mock", blueprint_id: b.id })} />
      </View>
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  // The row between the paper's lines and Start, ruled off as the
  // builder's rows are.
  books: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  disclose: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 6 },
  discloseText: { color: colors.muted, fontSize: 14.5, fontWeight: "700" },
  mix: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  mixName: { flex: 1, color: colors.text, fontSize: 15 },
  mixCount: { color: colors.muted, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
}));
