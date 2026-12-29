// One SAT-style test as it stands (web/src/prep/sat/SatMockPage.tsx), read
// fresh from the server each time: the server deals module 2 once module 1
// is marked, and keeps the clocks. So this shows the module to sit (in the
// player, as a CBT paper), the break between the sections, or, once every
// module is sat, the result.
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, ErrorBox, Loading, Note, useText } from "@/components/ui";
import { Player } from "@/features/prep/Player";
import { breakLeft, sectionName, type SatMock } from "@/features/prep/sat";
import { clockLabel } from "@/features/prep/player";
import { useBrand } from "@/lib/brand";
import { gutter, useColors } from "@/lib/theme";

export default function SatMockScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const qc = useQueryClient();
  const mock = useQuery({
    queryKey: ["prep", "sat", "mock", id], queryFn: () => api.get("/api/v1/prep/sat/mocks/{id}", { params: { id } }),
    enabled: id > 0, staleTime: Infinity, meta: { sitting: true },
  });
  const again = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["prep", "sat", "mocks"] });
    mock.refetch();
  }, [mock, qc]);
  if (mock.isPending) return <Screen title="SAT practice"><Loading label="Opening your test…" /></Screen>;
  if (mock.error) return <Screen title="SAT practice"><ErrorBox message={mock.error.message} onRetry={() => mock.refetch()} /></Screen>;
  const m = mock.data;
  if (m.state === "finished") return <Redirect href={`/prep/sat/${id}/result`} />;
  if (m.state === "break") return <SatBreak mock={m} onGo={(next) => qc.setQueryData(["prep", "sat", "mock", id], next)} />;
  if (!m.current) return <Screen title="SAT practice"><ErrorBox message="This test has nothing to sit." /></Screen>;
  // A new module is a new player: its own clock, answers and grid.
  return <SatModule key={m.current.session_id} sessionId={m.current.session_id} onDone={again} />;
}

function SatModule({ sessionId, onDone }: { sessionId: number; onDone: () => void }) {
  const q = useQuery({
    queryKey: ["prep", "session", sessionId], queryFn: () => api.get("/api/v1/prep/sessions/{id}", { params: { id: sessionId } }),
    staleTime: Infinity, meta: { sitting: true },
  });
  // Finished elsewhere (on the website, or time up): the test knows what is next.
  const finished = q.data?.finished_at;
  useEffect(() => { if (finished) onDone(); }, [finished, onDone]);
  if (q.isPending || finished) return <Screen title="SAT practice"><Loading label="Opening the module…" /></Screen>;
  if (q.error) return <Screen title="SAT practice"><ErrorBox message={q.error.message} onRetry={() => q.refetch()} /></Screen>;
  return <Player session={q.data} onDone={onDone} />;
}

/** The break between Reading and Writing and Math. The learner may go on
 * sooner; when the time is up, Math starts by itself while this is on
 * screen, as the real test resumes after its break. */
function SatBreak({ mock, onGo }: { mock: SatMock; onGo: (m: SatMock) => void }) {
  const brand = useBrand();
  const colors = useColors();
  const text = useText();
  // The server's clock, from its own server_now, so a phone set fast does
  // not end the break early.
  const [offset] = useState(() => Date.parse(mock.server_now) - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  const next = useMutation({ mutationFn: () => api.post("/api/v1/prep/sat/mocks/{id}/next", undefined, { params: { id: mock.id } }), onSuccess: onGo });
  const started = useRef(false);
  const left = breakLeft(mock, now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(t);
  }, [offset]);
  const go = useCallback(() => {
    if (started.current) return;
    started.current = true;
    next.mutate(undefined, { onError: () => { started.current = false; } });
  }, [next]);
  useEffect(() => { if (left === 0) go(); }, [go, left]);
  const section = sectionName(mock.next_section ?? "math");
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: gutter }}>
      <View style={{ width: "100%", maxWidth: 480, alignSelf: "center", backgroundColor: colors.card, borderRadius: 22, padding: 24, alignItems: "center", gap: 12, borderWidth: 1, borderColor: colors.line }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: brand.soft, alignItems: "center", justifyContent: "center" }}>
          <Icon name="clock" size={30} color={brand.primary} />
        </View>
        <Text style={text.label}>{mock.title}</Text>
        <Text style={text.h1}>Break</Text>
        <Text style={{ fontSize: 48, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"] }} accessibilityLabel={`${clockLabel(left)} left of the break`}>{clockLabel(left)}</Text>
        <Text style={[text.muted, { textAlign: "center" }]}>{`Reading and Writing is done. Stand up, drink some water, rest your eyes. ${section} starts when the break ends, or now if you are ready.`}</Text>
        {next.error ? <Note tone="warn" text={(next.error as Error).message} /> : null}
        <Button kind="primary" icon="play" label={`Start ${section} now`} busy={next.isPending} onPress={go} style={{ alignSelf: "stretch" }} />
        <Button label="Come back later" onPress={() => router.back()} style={{ alignSelf: "stretch" }} />
      </View>
    </SafeAreaView>
  );
}
