// Sitting a scholarship's paper on the phone, and reading the result after
// (docs/scholarships.md, "Sitting"; the website's web/src/scholarships/
// SitPage.tsx and web/src/sitting/PaperSitting.tsx). Sat in the app, unlike
// a school's exam: a scholarship paper is bound to no device and asks for
// no Safe Exam Browser or camera; it is the reference and the PIN, the
// server's clock, answers kept as they go and marking on submit, all of
// which a phone does as well as a browser. The clock counts down to the
// server's deadline by the server's own "now", and every save and the
// submit carry the sitting key the paper was opened with
// (features/scholarships/sitting.ts says why). (A programme that one day turns
// on remote proctoring, which docs/scholarship-programmes.md plans as
// opt-in, would be sat on the website; none can today.)
//
// What the app adds: the answers are saved at once when the app goes to
// the background (a phone call, the screen locking), not only four seconds
// after the last tap; and a grid of the questions to move about by.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, ScrollView, Text, TextInput, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api, ApiError } from "@/api/client";
import { MathText } from "@/components/MathText";
import { NoTextSelection } from "@/components/ReadingText";
import { Screen } from "@/components/Screen";
import { Button, Card, ErrorBox, Note, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { Field } from "@/features/scholarships/parts";
import { ChoiceList, ClockPill, ConfirmSubmit, PaperBar, QuestionGrid, WhereLine } from "@/features/sitting/parts";
import { scoreText, type SitResult } from "@/features/scholarships/rules";
import { answeredCount, AUTO_SUBMIT_TRIES, autoSubmitWait, cleanReference, clockText, endsAtOnThisPhone, SAVE_AFTER_MS, secondsLeft, sittingBody, submitWarning } from "@/features/scholarships/sitting";
import { load, remove, save } from "@/lib/storage";
import { wordCount } from "@/features/exams/sitting";
// The one answer limit, shared with the website and the server.
import { MAX_ANSWER, answerCountText } from "../../../../../web/src/marking/limits";

type Key = { reference: string; pin: string };
// endsAt is the server's deadline on this phone's clock; sittingKey goes
// back with every save and the submit.
type Paper = { name: string; questions: { id: number; stem: string; options: string[] | null; type: string }[]; endsAt: number; sittingKey: string };

// The sitting key of a paper opened on this phone, kept with the sign-in
// (the Keychain / Keystore) until the paper is handed in: an app closed in
// the middle of a paper opens it again with the key, so a reference locked
// meanwhile by somebody else's wrong PINs does not shut the candidate out
// of their own sitting. The website keeps it for the tab in the same way.
const keptAs = (reference: string) => `sitting-key.${reference.replace(/[^A-Za-z0-9._-]/g, "_")}`;

export default function Sit() {
  const st = useSt();
  const text = useText();
  const params = useLocalSearchParams<{ reference?: string }>();
  const [reference, setReference] = useState(params.reference ?? "");
  const [pin, setPin] = useState("");
  const [paper, setPaper] = useState<Paper | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [finished, setFinished] = useState(false);
  const [handedIn, setHandedIn] = useState(false);
  // One object while the reference and PIN stay as typed: the sitting's
  // save is built on it and must not be re-made at every answer.
  const key: Key = useMemo(() => ({ reference: cleanReference(reference), pin: pin.trim() }), [reference, pin]);

  const opening = useMutation({
    mutationFn: async () => api.post("/api/v1/scholarships/sit/start", sittingBody({ ...key, sittingKey: (await load(keptAs(key.reference))) ?? "" }), { public: true }),
    onSuccess: (p) => {
      setPaper({ name: p.name, questions: p.questions ?? [], endsAt: endsAtOnThisPhone(p.deadline, p.now), sittingKey: p.sitting_key });
      save(keptAs(key.reference), p.sitting_key).catch(() => { /* asked for the PIN again after a restart */ });
      setAnswers(p.answers ?? {});
    },
    // Already handed in (409): there is nothing to start, only the result.
    onError: (e) => { if (e instanceof ApiError && e.status === 409) setHandedIn(true); },
  });

  if (finished) {
    return (
      <Screen title="Submitted" testID="sit-done">
        <Card style={st.card}>
          <Text style={text.h2}>Your paper has been submitted</Text>
          <Note tone="ok" style={{ marginTop: 10 }} text="Thank you. Your answers are in and marked. Your score and place are shown here once the organisers publish the results, and emailed to you." />
          <ResultButton k={key} label="See my result" />
          <Button label="Back to Scholarships" onPress={() => router.replace("/scholarships" as never)} style={{ marginTop: 10 }} />
        </Card>
      </Screen>
    );
  }
  if (paper) {
    return <Sitting paper={paper} k={key} answers={answers} setAnswers={setAnswers}
      onDone={() => { remove(keptAs(key.reference)).catch(() => {}); setFinished(true); }} />;
  }

  const ready = key.reference !== "" && key.pin !== "";
  return (
    <Screen title="Sit the scholarship exam" testID="sit">
      <Card style={[st.card, { gap: 12 }]}>
        <Text style={text.muted}>Use the reference you were given when you registered and the PIN that was emailed to you (or shown when you registered).</Text>
        <Field label="Your reference" hint="Like SCH-ABCD2345" value={reference} onChangeText={(v) => { setReference(v); setHandedIn(false); }}
          autoCapitalize="characters" autoCorrect={false} testID="sit-reference" />
        <Field label="PIN" hint="Six figures" value={pin} onChangeText={(v) => { setPin(v); setHandedIn(false); }} keyboardType="number-pad" maxLength={6} testID="sit-pin" />
        {opening.error && !handedIn ? <ErrorBox message={opening.error.message} /> : null}
        {handedIn ? <Note text="This paper has been handed in already." /> : (
          <Button kind="primary" icon="clipboard" label={opening.isPending ? "Opening…" : "Start the exam"} busy={opening.isPending} disabled={!ready}
            onPress={() => opening.mutate()} testID="sit-start" />
        )}
        <ResultButton k={key} label="I have sat it: see my result" onHandedIn={() => setHandedIn(true)} />
      </Card>
      <Text style={[text.small, { paddingHorizontal: gutter, marginTop: 14 }]}>The clock starts when the paper opens and keeps running if you leave the app. Your answers are kept as you go, so a lost connection loses nothing.</Text>
    </Screen>
  );
}

function ResultButton({ k, label, onHandedIn }: { k: Key; label: string; onHandedIn?: () => void }) {
  const st = useSt();
  const text = useText();
  const [result, setResult] = useState<SitResult | null>(null);
  const ask = useMutation({
    mutationFn: () => api.post("/api/v1/scholarships/sit/result", k, { public: true }),
    onSuccess: (r) => { setResult(r); if (r.submitted) onHandedIn?.(); },
  });
  if (result) {
    if (!result.submitted) return <Note text={`You have not sat ${result.name} yet.`} style={{ marginTop: 10 }} />;
    if (!result.published) return <Note text={`The results of ${result.name} are not out yet. You will be emailed when they are.`} style={{ marginTop: 10 }} />;
    return (
      <View style={st.result} testID="sit-result">
        <Text style={st.resultTitle}>{`Your result: ${result.name}`}</Text>
        <View style={{ flexDirection: "row", gap: 24 }}>
          <View><Text style={text.label}>Score</Text><Text style={st.resultValue}>{scoreText(result.score, result.total ?? 0)}</Text></View>
          <View><Text style={text.label}>Place</Text><Text style={st.resultValue}>{`${result.rank} of ${result.ranked}`}</Text></View>
        </View>
      </View>
    );
  }
  return (
    <>
      {ask.error ? <ErrorBox message={ask.error.message} /> : null}
      <Button label={ask.isPending ? "Looking…" : label} busy={ask.isPending} disabled={!k.reference || !k.pin} onPress={() => ask.mutate()} style={{ marginTop: 4 }} testID="sit-see-result" />
    </>
  );
}

/** The paper being sat: nothing on it may be selected or copied, as in a
 * school exam (components/ReadingText.tsx, NoTextSelection). */
function Sitting(props: Parameters<typeof SittingPaper>[0]) {
  return <NoTextSelection><SittingPaper {...props} /></NoTextSelection>;
}

function SittingPaper({ paper, k, answers, setAnswers, onDone }: {
  paper: Paper; k: Key; answers: Record<string, string>; setAnswers: (f: (a: Record<string, string>) => Record<string, string>) => void; onDone: () => void;
}) {
  const st = useSt();
  const text = useText();
  const colors = useColors();
  const [at, setAt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [grid, setGrid] = useState(false);
  const [left, setLeft] = useState(() => secondsLeft(paper.endsAt));
  // The reference, the PIN and the sitting key, as every call sends them;
  // one object for the sitting, so the save below is made once.
  const body = useMemo(() => sittingBody({ ...k, sittingKey: paper.sittingKey }), [k, paper.sittingKey]);
  // The answers as they stand, for the save and the submit (set after each
  // render; the save effect below runs after this one).
  const latest = useRef(answers);
  useEffect(() => { latest.current = answers; }, [answers]);

  const sending = useMutation({
    mutationFn: () => api.post("/api/v1/scholarships/sit/submit", { ...body, answers: latest.current }, { public: true }),
    onSuccess: () => { setConfirming(false); onDone(); },
    // Past the deadline the server closes the paper with the answers saved
    // in time and answers 409: it is handed in all the same.
    onError: (e) => { if (e instanceof ApiError && e.status === 409) { setConfirming(false); onDone(); } },
  });

  // Saved quietly, a few seconds after the last change: a failed save is
  // retried by the next one, and the submit sends everything again anyway.
  const saved = useRef(JSON.stringify(answers));
  // `body` is memoised, so the save (and the timer and the AppState
  // listener built on it) is made once for the sitting.
  const saveNow = useCallback(() => {
    const now = JSON.stringify(latest.current);
    if (now === saved.current) return;
    saved.current = now;
    api.put("/api/v1/scholarships/sit/answers", { ...body, answers: latest.current }, { public: true }).catch(() => { saved.current = ""; });
  }, [body]);
  useEffect(() => {
    const t = setTimeout(saveNow, SAVE_AFTER_MS);
    return () => clearTimeout(t);
  }, [answers, saveNow]);
  // Leaving the app (a call, the screen locking) saves at once.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active") saveNow(); });
    return () => sub.remove();
  }, [saveNow]);

  // The clock runs to the server's deadline; time up submits what there
  // is, as a real hall does.
  useEffect(() => {
    const t = setInterval(() => setLeft(secondsLeft(paper.endsAt)), 1000);
    return () => clearInterval(t);
  }, [paper.endsAt]);
  const submitting = sending.isPending;
  // How many time-up submits have failed: state, not the mutation's pending
  // flag, because a submit refused at once can start and fail within one
  // render, and the effect would never see it happen. A failed one is tried
  // again after a longer wait each time (autoSubmitWait); it used to be
  // sent once and then left to the candidate.
  const [autoFailures, setAutoFailures] = useState(0);
  const sendNow = sending.mutate;
  useEffect(() => {
    if (left !== 0 || submitting || sending.isSuccess || autoFailures >= AUTO_SUBMIT_TRIES) return;
    // A 409 is the paper already closed with what was saved in time: done, not failed.
    const t = setTimeout(() => sendNow(undefined, { onError: (e) => { if (!(e instanceof ApiError && e.status === 409)) setAutoFailures((n) => n + 1); } }), autoSubmitWait(autoFailures));
    return () => clearTimeout(t);
  }, [left, submitting, sending.isSuccess, autoFailures, sendNow]);

  const q = paper.questions[at];
  const total = paper.questions.length;
  const answered = answeredCount(paper.questions, answers);
  const value = q ? answers[String(q.id)] ?? "" : "";
  const set = (v: string) => { if (q) setAnswers((a) => ({ ...a, [String(q.id)]: v })); };
  const low = left < 120;

  const cells = useMemo(() => paper.questions.map((x, i) => {
    const on = (answers[String(x.id)] ?? "").trim() !== "";
    return { key: x.id, number: i + 1, answered: on, label: `Question ${i + 1}${on ? ", answered" : ""}` };
  }), [answers, paper.questions]);

  return (
    // A short title beside the clock (a programme's name rarely fits a
    // phone's width at the large title size); the name goes under it. The
    // pieces are the ones a school's exam is sat with (features/sitting).
    <Screen title="The paper" back={false} scroll={false} testID="sit-paper"
      right={<ClockPill label={clockText(left)} tone={low ? "danger" : "calm"} spoken={`${Math.ceil(left / 60)} minutes left`} />}>
      <WhereLine name={paper.name} line={`Question ${at + 1} of ${total} · ${answered} answered`} onPress={() => setGrid(true)} />
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        {q ? (
          <>
            <MathText text={q.stem} style={st.stem} />
            {(q.options ?? []).length > 0 ? (
              <ChoiceList options={q.options ?? []} value={value} onPick={set} testIDPrefix="sit-option" />
            ) : (
              <View style={{ gap: 6 }}>
                <Text style={text.label}>Your answer</Text>
                <TextInput value={value} onChangeText={set} multiline={q.type === "essay" || q.type === "practical"} placeholder="Type your answer" placeholderTextColor={colors.subtle}
                  maxLength={q.type === "essay" ? MAX_ANSWER : undefined}
                  style={[st.input, (q.type === "essay" || q.type === "practical") && { minHeight: 200, textAlignVertical: "top", paddingTop: 12 }]} accessibilityLabel="Your answer" testID="sit-typed" />
                {/* An essay stops at the one answer limit, counted as it is typed. */}
                {q.type === "essay" ? <Text style={[text.small, { textAlign: "right" }]} testID="sit-count">{answerCountText(wordCount(value), value)}</Text>
                  : q.type === "practical" ? <Text style={text.small}>Write it out in full. A person marks it after you submit.</Text> : null}
              </View>
            )}
          </>
        ) : <Note text="This paper has no questions." />}
      </ScrollView>
      <PaperBar first={at === 0} last={at >= total - 1} onPrevious={() => setAt((i) => i - 1)} onNext={() => setAt((i) => i + 1)} onSubmit={() => setConfirming(true)} testIDPrefix="sit" />

      <QuestionGrid visible={grid} onClose={() => setGrid(false)} cells={cells} current={at} onGo={(i) => { setAt(i); setGrid(false); }}
        summary={`${answered} of ${total} answered. Tap one to go to it.`} />

      <ConfirmSubmit visible={confirming} title="Submit your paper?" message={submitWarning(answered, total)} busy={submitting}
        error={sending.error && !(sending.error instanceof ApiError && sending.error.status === 409) ? sending.error.message : null}
        onConfirm={() => sending.mutate()} onCancel={() => setConfirming(false)} testID="sit-confirm" />
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  card: { marginHorizontal: gutter },
  stem: { color: colors.text, fontSize: 17.5, lineHeight: 26 },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 50, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  result: { marginTop: 10, padding: 14, borderRadius: 12, backgroundColor: colors.okBg, borderWidth: 1, borderColor: colors.okBd, gap: 8 },
  resultTitle: { color: colors.okFg, fontSize: 16, fontWeight: "800" },
  resultValue: { color: colors.text, fontSize: 22, fontWeight: "800" },
}));
