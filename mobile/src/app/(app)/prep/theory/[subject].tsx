// One theory question at a time (GET /prep/theory/{subject}/next, then
// POST .../questions/{id}/mark): the learner writes the answer; the marker
// says which key points were made (ticked) and missed, whether anything said
// was wrong, and shows the model answer. Practice only: nothing is kept.
// For a question whose drawings are marked (drawing_marked: it asks for a
// drawing and the server has a model that sees pictures), a drawing with
// ink goes with the answer as the pad's PNG, is marked, and is kept
// nowhere; the result says which points the words made and which the
// drawing did. For any other question the drawing stays on the phone and
// is shown again beside the model answer for the learner to compare.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Button, Card, Empty, ErrorBox, Loading, Note, useText } from "@/components/ui";
import { QuestionImage } from "@/features/prep/QuestionImage";
import { TheoryNotYet } from "@/features/prep/TheoryNotYet";
import { WorkedInput, WorkedResult, type WorkedState } from "@/features/prep/WorkedParts";
import type { TheoryMarked, TheoryQuestion as Question } from "@/api/prep";
import { blankCells, workedBody, workedTouched } from "../../../../../../web/src/prep/worked";
import { Drawings } from "@/features/drawing/Drawings";
import { applyChange, type LocalDrawing } from "@/features/drawing/local";
import { LIMITS, hasInk } from "@/features/drawing/model";
import { wordCount } from "@/features/exams/sitting";
// The one answer limit, shared with the website and the server.
import { MAX_ANSWER, answerCountText } from "../../../../../../web/src/marking/limits";
import { gutter, makeStyles, useColors } from "@/lib/theme";

export default function TheoryQuestion() {
  const p = useLocalSearchParams<{ subject: string; name?: string }>();
  const subject = Number(p.subject);
  const qc = useQueryClient();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [after, setAfter] = useState(0);
  const [answer, setAnswer] = useState("");
  const [drawings, setDrawings] = useState<LocalDrawing[]>([]);
  const [pngs, setPngs] = useState<Record<string, string>>({});
  // A graph question's table, graph paper and readings, marked by code with
  // the words (WorkedParts); kept per question, dropped with Next.
  const [work, setWork] = useState<{ id: number; state: WorkedState } | null>(null);
  // Whether this server marks answers at all, from the subjects' list (cached
  // from the Theory screen): a link or a kept screen can land here when it
  // does not, and is told so rather than shown a question it cannot mark.
  const list = useQuery({ queryKey: ["prep", "theory"], queryFn: () => api.get("/api/v1/prep/theory"), staleTime: 5 * 60_000 });
  const on = list.data?.on;
  const q = useQuery({
    queryKey: ["prep", "theory", subject, after],
    queryFn: () => api.get("/api/v1/prep/theory/{subject_id}/next", { params: { subject_id: subject }, query: after ? { after } : {} }),
    // Each request deals another question at random: marked dealt, coming
    // back to the app (a screenshot, another app) keeps this one and the
    // answer typed under it (lib/queryMeta.ts). "Next question" is a new key.
    enabled: subject > 0, staleTime: Infinity, meta: { dealt: true },
  });
  const drawingMarked = !!q.data?.drawing_marked;
  const qd = q.data as Question | undefined;
  const worked = qd?.worked ?? null;
  const ws: WorkedState | null = worked && qd
    ? (work?.id === qd.id ? work.state : { open: false, table: blankCells(worked.table?.rows), drawing: null, steps: (worked.steps ?? []).map(() => "") })
    : null;
  const touched = !!ws && workedTouched(ws.table, ws.drawing, ws.steps);
  const inked = drawingMarked ? drawings.filter((d) => hasInk(d.drawing) && pngs[d.key]).map((d) => ({ image: pngs[d.key]! })) : [];
  const mark = useMutation({
    mutationFn: (v: { id: number; answer: string; drawings: { image: string }[]; worked?: ReturnType<typeof workedBody> }) => api.post("/api/v1/prep/theory/questions/{id}/mark",
      { answer: v.answer, ...(v.drawings.length ? { drawings: v.drawings } : {}), ...(v.worked ? { worked: v.worked } : {}) }, { params: { id: v.id } }) as Promise<TheoryMarked>,
  });
  // Skip and Next question are one move, as on the website (TheoryPage's
  // next): the answer, the drawings and any marking are dropped, and the
  // question after this one is asked for on its own dealt key. The subject's
  // older deals are only marked stale (refetchType "none"): refetching them
  // now would deal, and throw away, a question nobody sees, but coming back
  // to the subject later deals afresh instead of showing a cached one.
  const next = () => {
    if (!q.data) return;
    setAnswer(""); setDrawings([]); setPngs({}); setWork(null); mark.reset();
    setAfter(q.data.id);
    void qc.invalidateQueries({ queryKey: ["prep", "theory", subject], refetchType: "none" });
  };
  const m = mark.data;
  const drawingDone = m?.drawing.status === "marked";
  const found: Record<string, string> = { text: "In your words", drawing: "In your drawing", both: "In your words and drawing" };
  return (
      <Screen title={p.name ?? "Theory"}>
        {on === false ? <TheoryNotYet /> : q.isPending ? <Loading /> : q.error ? (q.error as { status?: number }).status === 404
          // The server deals at random and never runs out; 404 means the
          // subject has no theory question to practise (any more).
          ? <Empty icon="pencil" title="No theory questions yet" text="Theory questions with marking guides are being added, subject by subject." />
          : <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : (
          <View style={{ paddingHorizontal: gutter, gap: 14 }}>
            <Card style={{ gap: 8 }}>
              {worked ? <Text style={text.label}>{`${worked.marks} marks`}</Text> : q.data.points > 0 ? <Text style={text.label}>{`${q.data.points} point${q.data.points === 1 ? "" : "s"}${drawingMarked ? " · drawing marked" : ""}`}</Text> : null}
              <MathText text={q.data.stem} style={{ fontSize: 17.5, lineHeight: 26, color: colors.text }} selectable />
              <QuestionImage imageKey={q.data.stem_image_key} alt="The question's picture" />
            </Card>
            {/* A question with worked parts is marked on them alone, one
                result: no answer box or drawings beside them. */}
            {!worked ? (
              <View style={{ gap: 6 }}>
                <TextInput value={answer} onChangeText={setAnswer} multiline editable={!m} maxLength={MAX_ANSWER} placeholder="Write your answer here, as in the exam"
                  placeholderTextColor={colors.subtle} style={st.answer} accessibilityLabel="Your answer" testID="theory-answer" />
                {!m ? <Text style={[text.small, { textAlign: "right" }]} testID="theory-count">{answerCountText(wordCount(answer), answer)}</Text> : null}
              </View>
            ) : null}
            {!m && worked && ws ? <WorkedInput worked={worked} state={ws} onChange={(state) => setWork({ id: q.data.id, state })} /> : null}
            {!m && !worked ? (
              <Drawings items={drawings} max={LIMITS.perExamAnswer} picture={drawingMarked} testIDPrefix="theory-drawing"
                onSave={(key, d, png) => { setDrawings((prev) => applyChange(prev, key, d)); if (png) setPngs((prev) => ({ ...prev, [key]: png })); }}
                onRemove={(key) => setDrawings((prev) => applyChange(prev, key, null))} />
            ) : null}
            {!m ? (
              <View style={st.actions}>
                <Button label="Skip" onPress={next} disabled={mark.isPending} testID="theory-skip" />
                <Button kind="primary" label="Mark my answer" icon="check" busy={mark.isPending} disabled={!on || (worked ? !touched : !answer.trim() && inked.length === 0)}
                  onPress={() => mark.mutate({ id: q.data.id, answer, drawings: inked, worked: ws && touched ? workedBody(ws.table, ws.drawing, ws.steps) : undefined })} style={{ flex: 1 }} testID="theory-mark" />
              </View>
            ) : null}
            {mark.error ? <ErrorBox message={mark.error.message} /> : null}
            {m ? (
              <>
                {worked && ws && m.worked ? <WorkedResult worked={worked} check={m.worked} state={ws} /> : null}
                {m.total > 0 ? <Card style={{ gap: 10 }}>
                  <Text style={text.h2}>{`You made ${m.made} of ${m.total} points`}</Text>
                  {(m.points ?? []).map((k, i) => (
                    <View key={i} style={st.point}>
                      <Icon name={k.made ? "tickFill" : "x"} size={20} color={k.made ? colors.ok : colors.subtle} />
                      <View style={{ flex: 1 }}>
                        <MathText text={k.text} style={{ fontSize: 15.5, lineHeight: 22, color: k.made ? colors.text : colors.muted }} selectable />
                        {drawingDone && k.made ? <Text style={text.small}>{found[k.by]}</Text> : null}
                      </View>
                    </View>
                  ))}
                  {m.says_wrong ? <Note tone="warn" text="Part of your answer says something that is not right. Check it against the model answer." /> : null}
                  {drawingDone && m.drawing.says_wrong ? <Note tone="warn" text="Something in your drawing looks wrong. Check its labels and shapes against the model answer." /> : null}
                  {drawingDone || m.drawing.status === "failed" ? <Text style={text.small} testID="theory-ai-note">Experimental marking.</Text> : null}
                </Card> : null}
                <Card style={{ gap: 8 }}>
                  <Text style={text.label}>Model answer</Text>
                  <MathText text={m.model_answer} style={{ fontSize: 15.5, lineHeight: 23, color: colors.text }} selectable />
                </Card>
                {drawings.length > 0 ? (
                  <Card style={{ gap: 8 }} testID="theory-your-drawings">
                    <Text style={text.label}>Your drawings</Text>
                    <Drawings items={drawings} max={LIMITS.perExamAnswer} picture={false} disabled testIDPrefix="theory-drawn" />
                    {m.drawing.status === "failed" ? <Text style={text.small}>Your drawing could not be marked just now.</Text>
                      : !drawingDone ? <Text style={text.small}>Drawings are not marked here.</Text> : null}
                  </Card>
                ) : null}
                <Button kind="primary" label="Next question" icon="right" onPress={next} />
              </>
            ) : null}
          </View>
        )}
      </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  answer: { minHeight: 180, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 14, padding: 14, fontSize: 16, lineHeight: 23, color: colors.text, backgroundColor: colors.input, textAlignVertical: "top" },
  point: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  actions: { flexDirection: "row", gap: 10 },
}));
