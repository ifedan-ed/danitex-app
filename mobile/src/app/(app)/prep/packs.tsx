// Question packs (web/src/prep/PacksPage.tsx, GET /prep/packs): sets of
// questions chosen by teachers, found by subject, exam and year and paged
// (before_id), each practised online at once or sat as a timed mock (never
// one whose answers went out with it: it can never be a test).
//
// The phone adds what the website cannot: "Download" keeps a pack on the
// phone with its answers (when the curator allows them offline) and starts
// its session while there is a signal, so it can be practised on the bus
// with none. Kept packs come first.
import { useCallback, useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useInfiniteQuery } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";

import { api } from "@/api/client";
import type { PackView } from "@/api/prep";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { Badge, Button, Card, Empty, ErrorBox, Group, Loading, SectionTitle, useText, useToast } from "@/components/ui";
import { CheckRow, PickRow } from "@/features/prep/BuilderParts";
import { useStartSession, useSubjects, useTargets } from "@/features/prep/hooks";
import { isStale, packQuery, packStore, packYears, type KeptPack, type PackFilter } from "@/features/prep/packs";
import { gutter } from "@/lib/theme";

const kept = packStore();
type Panel = "subject" | "exam" | "year";

export default function Packs() {
  const toast = useToast();
  const text = useText();
  const subjects = useSubjects();
  const targets = useTargets();
  const start = useStartSession();
  const [f, setF] = useState<PackFilter>({});
  const [panel, setPanel] = useState<Panel | null>(null);
  const q = useInfiniteQuery({
    queryKey: ["prep", "packs", f],
    queryFn: ({ pageParam }) => api.get("/api/v1/prep/packs", { query: packQuery(f, pageParam) }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_before_id || undefined,
  });
  const [mine, setMine] = useState<KeptPack[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(async () => {
    const all = await Promise.all((await kept.ids()).map((id) => kept.get(id)));
    setMine(all.filter((x): x is KeptPack => !!x));
  }, []);
  // Read again each time the screen comes into view (the first time
  // included), so a pack practised or removed elsewhere shows as it is.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const download = async (p: PackView) => {
    setBusy(p.id);
    try {
      const doc = await api.get("/api/v1/prep/packs/{id}/download", { params: { id: p.id }, query: p.answers_offline ? { answers: true } : {} });
      // The session starts now, while there is a signal; answers go to it later.
      const s = await api.post("/api/v1/prep/sessions", { pack_id: p.id, mode: "practice" });
      await kept.put({ pack: doc, sessionId: s.id, downloadedAt: new Date().toISOString() });
      await load();
      toast(p.answers_offline ? "Downloaded with its answers: practise it offline" : "Downloaded: answers are marked when you're online");
    } catch (e) {
      toast((e as Error).message, { error: true });
    }
    setBusy(null);
  };
  const forget = async (id: number) => { await kept.remove(id); await load(); };

  const exams = useMemo(() => (targets.data ?? []).filter((t) => t.kind === "exam"), [targets.data]);
  const subjectName = (id: number | undefined) => (subjects.data ?? []).find((s) => s.id === id)?.name ?? "";
  const examName = (slug: string | null | undefined) => (slug ? exams.find((t) => t.slug === slug)?.name ?? slug.toUpperCase() : "");
  const years = useMemo(() => packYears(), []);
  const packs = (q.data?.pages ?? []).flatMap((p) => p.packs ?? []).filter((p) => p.status === "published");
  const filtered = !!(f.subjectId || f.target);
  const pick = (next: PackFilter) => { setF(next); setPanel(null); };
  // Which pack is starting, and how: its button waits, the others hold off.
  const starting = start.isPending ? start.variables : null;

  return (
    <Screen title="Question packs" refreshing={q.isRefetching} onRefresh={() => { q.refetch(); load(); }}>
      {mine.length ? (
        <>
          <SectionTitle title="On this phone" />
          <View style={{ gap: 10, paddingHorizontal: gutter }}>
            {mine.map((k) => {
              const live = packs.find((p) => p.id === k.pack.id);
              return (
                <Card key={k.pack.id} style={{ gap: 8 }} onPress={() => router.push(`/prep/pack/${k.pack.id}`)} testID={`kept-${k.pack.id}`}>
                  <Text style={text.h2}>{k.pack.title}</Text>
                  <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                    <Badge label={`${(k.pack.questions ?? []).length} questions`} />
                    <Badge tone={k.pack.answers_included ? "ok" : "neutral"} label={k.pack.answers_included ? "Answers on phone" : "Marked online"} />
                    {live && isStale(k, live.version) ? <Badge tone="warn" label="Newer version" /> : null}
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button small kind="primary" label="Practise" icon="play" onPress={() => router.push(`/prep/pack/${k.pack.id}`)} style={{ flex: 1 }} />
                    <Button small label="Remove" icon="trash" onPress={() => forget(k.pack.id)} />
                  </View>
                </Card>
              );
            })}
          </View>
        </>
      ) : null}
      <SectionTitle title="Packs" right={filtered ? <Button small label="Clear" onPress={() => setF({})} testID="packs-clear" /> : undefined} />
      <Group>
        <PickRow label="Subject" chosen={f.subjectId ? [subjectName(f.subjectId)] : []} none="Any" onPress={() => setPanel("subject")} testID="filter-subject" />
        <PickRow label="Exam" chosen={f.target ? [examName(f.target)] : []} none="Any" onPress={() => setPanel("exam")} last={!f.target} testID="filter-exam" />
        {f.target ? <PickRow label="Year" chosen={f.year ? [String(f.year)] : []} none="Any" onPress={() => setPanel("year")} last testID="filter-year" /> : null}
      </Group>
      <View style={{ height: 12 }} />
      {q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : packs.length === 0 ? (
        <Empty icon="pack" title={filtered ? "No packs match" : "No packs yet"}
          action={<Button kind="primary" label="Build a session" onPress={() => router.push("/prep/start")} />} />
      ) : (
        <View style={{ gap: 10, paddingHorizontal: gutter }}>
          {packs.map((p) => {
            const has = mine.some((k) => k.pack.id === p.id);
            const exam = examName(p.target);
            const mineStarting = starting?.pack_id === p.id;
            return (
              <Card key={p.id} style={{ gap: 8 }} testID={`pack-${p.id}`}>
                <Text style={text.h2}>{p.title}</Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {subjectName(p.subject_id) ? <Badge tone="brand" label={subjectName(p.subject_id)} /> : null}
                  {exam ? <Badge label={p.year ? `${exam} ${p.year}` : exam} /> : null}
                  <Badge label={`${p.questions} questions`} />
                  {p.answers_offline ? <Badge tone="warn" label="Practice only" /> : null}
                </View>
                {p.description ? <Text style={text.muted} numberOfLines={3}>{p.description}</Text> : null}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button small kind="primary" icon="play" label="Practise" style={{ flex: 1 }} disabled={start.isPending && !mineStarting}
                    busy={mineStarting && starting?.mode === "practice"} onPress={() => start.mutate({ pack_id: p.id, mode: "practice" })} testID={`practise-${p.id}`} />
                  {!p.answers_offline ? (
                    <Button small kind="outline" icon="timer" label="Sit as a mock" style={{ flex: 1 }} disabled={start.isPending && !mineStarting}
                      busy={mineStarting && starting?.mode === "mock"} onPress={() => start.mutate({ pack_id: p.id, mode: "mock" })} testID={`mock-${p.id}`} />
                  ) : null}
                </View>
                <Button small icon={has ? "check" : "download"} label={has ? "On this phone" : "Download"} disabled={has}
                  busy={busy === p.id} onPress={() => download(p)} testID={`download-${p.id}`} />
              </Card>
            );
          })}
          {q.hasNextPage ? <Button label="Show more" busy={q.isFetchingNextPage} onPress={() => q.fetchNextPage()} testID="packs-more" /> : null}
        </View>
      )}

      <Sheet open={panel === "subject"} title="Subject" onClose={() => setPanel(null)} tall>
        <FlatList data={[{ id: 0, name: "Any subject" }, ...(subjects.data ?? [])]} keyExtractor={(s) => String(s.id)}
          renderItem={({ item: s }) => <CheckRow radio label={s.name} on={(f.subjectId ?? 0) === s.id} onPress={() => pick({ ...f, subjectId: s.id || undefined })} testID={`subject-${s.id}`} />} />
      </Sheet>
      <Sheet open={panel === "exam"} title="Exam" onClose={() => setPanel(null)}>
        <FlatList data={[{ slug: "", name: "Any exam" }, ...exams]} keyExtractor={(t) => t.slug || "any"}
          // A year belongs to an exam: another exam keeps it, no exam drops it.
          renderItem={({ item: t }) => <CheckRow radio label={t.name} on={(f.target ?? "") === t.slug}
            onPress={() => pick({ ...f, target: t.slug || undefined, year: t.slug ? f.year : undefined })} testID={`exam-${t.slug || "any"}`} />} />
      </Sheet>
      <Sheet open={panel === "year"} title="Year" onClose={() => setPanel(null)} tall>
        <FlatList data={[0, ...years]} keyExtractor={(y) => String(y)}
          renderItem={({ item: y }) => <CheckRow radio label={y ? String(y) : "Any year"} on={(f.year ?? 0) === y} onPress={() => pick({ ...f, year: y || undefined })} testID={`year-${y}`} />} />
      </Sheet>
    </Screen>
  );
}
