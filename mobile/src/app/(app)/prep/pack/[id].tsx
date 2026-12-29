// A downloaded pack practised on the phone, signal or none (features/prep/
// packs.ts). Each answer is marked here from the pack's own answers (when it
// has them) and kept in the outbox; whenever the phone is online the
// waiting answers go to the pack's session, and Finish (online) gives the
// server's result, the one that counts.
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/api/client";
import { ScreenHead } from "@/components/Screen";
import { Bar, Button, Empty, Loading, Note, useToast } from "@/components/ui";
import { flush, outbox } from "@/features/prep/outbox";
import { packStore, type KeptPack } from "@/features/prep/packs";
import { markLocally } from "@/features/prep/player";
import { QuestionView, RevealPanel } from "@/features/prep/QuestionView";
import { aboutQuestion } from "@/features/learn/ask";
import { usePageRoom } from "@/lib/page";
import { gutter, makeStyles } from "@/lib/theme";

const kept = packStore();
const box = outbox();

export default function PackPlayer() {
  const { side } = usePageRoom();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const toast = useToast();
  const st = useSt();
  const [k, setK] = useState<KeptPack | null | undefined>(undefined);
  const [answers, setAnswers] = useState<Map<number, string>>(new Map());
  const [index, setIndex] = useState(0);
  const [waiting, setWaiting] = useState(0);
  const [online, setOnline] = useState(true);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    kept.get(id).then(async (got) => {
      setK(got);
      if (got) {
        const w = await box.list(got.sessionId);
        setAnswers(new Map(w.map((x) => [x.question_id, x.answer])));
        setWaiting(w.length);
      }
    });
  }, [id]);

  const sync = useCallback(async () => {
    if (!k) return;
    const r = await flush(box, k.sessionId, (a) => api.post("/api/v1/prep/sessions/{id}/answers", { answers: a }, { params: { id: k.sessionId } }));
    setWaiting(r.left);
    return !r.error;
  }, [k]);
  useEffect(() => NetInfo.addEventListener((s) => { const on = !!s.isConnected; setOnline(on); if (on) sync(); }), [sync]);

  if (k === undefined) return <SafeAreaView style={st.safe}><Loading /></SafeAreaView>;
  if (k === null) return <SafeAreaView style={st.safe}><ScreenHead title="Pack" /><Empty icon="pack" title="Not on this phone" text="Download it again from Question packs." /></SafeAreaView>;
  const qs = k.pack.questions ?? [];
  const cur = qs[index];
  const given = cur ? answers.get(cur.id) ?? null : null;
  const reveal = cur?.reveal ?? null;
  const right = given !== null && reveal ? markLocally(cur.question.type, given, reveal.correct_answer) : null;

  const answer = async (v: string) => {
    await box.put(k.sessionId, { question_id: cur.id, answer: v });
    setAnswers((m) => new Map(m).set(cur.id, v));
    setWaiting((n) => n + 1);
    if (online) sync();
  };
  const finish = async () => {
    setFinishing(true);
    const sent = await sync();
    if (!sent) { toast("You're offline. Your answers are kept; finish when you're back online.", { error: true }); setFinishing(false); return; }
    try {
      await api.post("/api/v1/prep/sessions/{id}/finish", undefined, { params: { id: k.sessionId } });
      await kept.remove(k.pack.id);
      router.replace(`/prep/result/${k.sessionId}`);
    } catch (e) { toast((e as Error).message, { error: true }); setFinishing(false); }
  };

  return (
    <SafeAreaView style={[st.safe, side > 0 && { paddingHorizontal: side }]}>
      <ScreenHead title={k.pack.title} />
      <View style={{ paddingHorizontal: gutter, gap: 6 }}>
        <Text style={st.count}>{`Question ${index + 1} of ${qs.length} · ${answers.size} answered${!online ? " · offline" : ""}${waiting ? ` · ${waiting} to send` : ""}`}</Text>
        <Bar value={answers.size / Math.max(1, qs.length)} />
      </View>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12 }}>
        {!k.pack.answers_included ? <Note text="This pack's answers stay on the server: you see whether you were right when your answers are sent." /> : null}
        {cur ? (
          <>
            <QuestionView key={cur.id} question={cur.question} label={`Question ${index + 1}`} given={given} correct={right} reveal={given !== null ? reveal : null}
              locked={given !== null} onAnswer={answer} />
            {given !== null && reveal ? <RevealPanel reveal={reveal} correct={right} given={given}
              // The tutor needs the network; a pack is often practised without it.
              about={online ? aboutQuestion(cur.id, cur.question, given, reveal.correct_answer) : undefined} /> : null}
          </>
        ) : null}
      </ScrollView>
      <View style={st.foot}>
        <Button label="Previous" icon="left" disabled={index === 0} onPress={() => setIndex(index - 1)} style={{ flex: 1 }} />
        {index < qs.length - 1 ? <Button kind="primary" label="Next" onPress={() => setIndex(index + 1)} style={{ flex: 1 }} />
          : <Button kind="primary" label="Finish" icon="flag" busy={finishing} onPress={finish} style={{ flex: 1 }} />}
      </View>
    </SafeAreaView>
  );
}

const useSt = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  count: { color: colors.muted, fontSize: 13.5 },
  foot: { flexDirection: "row", gap: 10, padding: gutter, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
}));
