// Sitting a school exam (the website's web/src/exams/SitExamPage.tsx): the
// PIN and the instructions, then the paper. Coming back (the app closed, a
// dropped connection) on this phone goes straight to the paper; the server
// knows the attempt by this phone's key (device.ts).
//
// An exam that needs Safe Exam Browser, or the camera, is never started or
// carried on here: its page says why (sitting.ts notInApp), with no PIN box
// to try. A camera exam is sat in a web browser on a computer.
import { useEffect, useRef, useState, type Ref } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect } from "expo-router";

import { ApiError } from "@/api/client";
import { Icon, type IconName } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Button, Card, ErrorBox, Loading, Note, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { examKeys, exams } from "./api";
import { deviceKey } from "./device";
import { ExamPlayer } from "./ExamPlayer";
import { mayStart, notInApp, pinFields, pinsProblem, whenText, type MyExam } from "./sitting";

export function SitExam({ id }: { id: number }) {
  const qc = useQueryClient();
  const key = useQuery({ queryKey: ["school", "exams", "device"], queryFn: deviceKey, staleTime: Infinity, gcTime: Infinity, meta: { noPersist: true } });
  const paper = useQuery({
    queryKey: examKeys.paper(id), queryFn: () => exams.paper(id, key.data!), enabled: id > 0 && !!key.data, retry: false, staleTime: Infinity,
    // The paper is never kept in the phone's week-long cache: its questions
    // belong to the sitting, and a stale copy would show a closed attempt.
    gcTime: 0, meta: { noPersist: true },
  });
  const mine = useQuery({ queryKey: examKeys.mine, queryFn: exams.mine });

  // After a cold launch offline there is no ExamPlayer listening yet.
  // Retry only failed reads when a connection returns, and once more when
  // the phone has checked that it reaches the internet: the first try can
  // go out before the new connection carries anything. The server still
  // decides whether this phone may reopen the paper. Never replay a PIN,
  // a device transfer or a hand-in, or replace a paper already on screen.
  useEffect(() => {
    if (!(id > 0)) return;
    return NetInfo.addEventListener((net) => {
      if (net.isConnected !== true || net.isInternetReachable === false) return;
      for (const queryKey of [examKeys.paper(id), examKeys.mine]) {
        const state = qc.getQueryState(queryKey);
        const error = state?.error;
        if (state?.fetchStatus !== "idle" || !(error instanceof ApiError) || error.status !== 0 || error.reason === "not-sent") continue;
        void qc.refetchQueries({ queryKey, type: "active", exact: true }, { cancelRefetch: false });
      }
    });
  }, [id, qc]);

  if (!(id > 0)) return <Redirect href={"/school/exams" as never} />;
  if (key.isPending || paper.isPending) return <Screen title="Exam"><Loading label="Opening the exam…" /></Screen>;
  if (key.error) return <Screen title="Exam"><ErrorBox message={key.error.message} onRetry={() => key.refetch()} /></Screen>;
  const exam = (mine.data ?? []).find((e) => e.id === id);
  // What the app does not run, first: for Safe Exam Browser the server
  // refuses the paper outside it (403), and the reason reads better than
  // the refusal; a camera exam the server would hand over, so this is what
  // keeps it out of the app.
  const not = exam ? notInApp(exam) : null;
  if (exam && not) return <NotHere title={exam.title} line={`${exam.subject_name} · ${exam.duration_minutes} minutes`} not={not} />;
  const notStarted = paper.error instanceof ApiError && paper.error.status === 404;
  // Refused (403) before the list has said whether this is a Safe Exam
  // Browser exam: wait for the list rather than show the bare refusal.
  if (paper.error instanceof ApiError && paper.error.status === 403 && mine.isPending) return <Screen title="Exam"><Loading label="Opening the exam…" /></Screen>;
  // Running on another phone or computer (the paper's only 409): once the
  // invigilator allows the move, starting again here takes it over.
  if (paper.error instanceof ApiError && paper.error.status === 409) return <OtherDevice id={id} deviceKey={key.data!} message={paper.error.message} />;
  if (paper.error && !notStarted) return <Screen title="Exam"><ErrorBox message={paper.error.message} onRetry={() => paper.refetch()} /></Screen>;
  if (paper.data?.status === "in_progress") {
    // The paper says so too, should it arrive before the list: a camera
    // exam's paper is never opened here, whatever started it.
    const running = notInApp({ seb_required: false, proctoring: paper.data.proctoring.mode });
    if (running) return <NotHere title={paper.data.title} not={running} />;
    return <ExamPlayer key={paper.data.attempt_id} paper={paper.data} deviceKey={key.data!} />;
  }
  if (mine.isPending) return <Screen title="Exam"><Loading label="Opening the exam…" /></Screen>;
  if (mine.error) return <Screen title="Exam"><ErrorBox message={mine.error.message} onRetry={() => mine.refetch()} /></Screen>;
  // Sat already: the result, unless the school granted a re-take.
  if (paper.data && !(exam && mayStart(exam))) return <Redirect href={`/school/exam/${id}/result` as never} />;
  if (!exam) return <Screen title="Exam"><Note tone="warn" text="This exam is not one of yours." style={{ margin: gutter }} /></Screen>;
  return <StartForm exam={exam} deviceKey={key.data!} again={Boolean(paper.data)} />;
}

function StartForm({ exam, deviceKey: key, again }: { exam: MyExam; deviceKey: string; again: boolean }) {
  const st = useSt();
  const colors = useColors();
  const tx = useText();
  const qc = useQueryClient();
  const fields = pinFields(exam.pin_mode);
  const [pin, setPin] = useState("");
  const [examPin, setExamPin] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // The empty box, when that is the problem; null marks both (a wrong PIN).
  const [badBox, setBadBox] = useState<"pin" | "examPin" | null>(null);

  const start = useMutation({
    mutationFn: () => exams.start(exam.id, key, fields.examPin ? { pin: pin.trim(), exam_pin: examPin.trim() } : { pin: pin.trim() }),
    onSuccess: (paper) => {
      qc.setQueryData(examKeys.paper(exam.id), paper);
      void qc.invalidateQueries({ queryKey: examKeys.mine });
    },
    onError: (err) => setProblem(err.message),
  });

  const submit = () => {
    const empty = pinsProblem(exam.pin_mode, pin, examPin);
    if (empty) {
      setBadBox(empty.box);
      setProblem(empty.message);
      return;
    }
    setBadBox(null);
    setProblem(null);
    start.mutate();
  };
  const open = exam.phase === "open";
  const hallBox = useRef<TextInput>(null);

  return (
    // The exam's name in full in the card: a head's one line cuts it short.
    <Screen title="Exam" testID="exam-start">
      <View>
        <Card style={st.card}>
          <Text style={tx.h2}>{exam.title}</Text>
          <View style={st.facts}>
            <Fact icon="clipboard" label="Subject" value={exam.subject_name} />
            <Fact icon="timer" label="Time allowed" value={`${exam.duration_minutes} min`} />
            <Fact icon="calendar" label="Opens" value={whenText(exam.opens_at)} />
            <Fact icon="clock" label="Closes" value={whenText(exam.closes_at)} />
          </View>
          {again ? <Note text={`Your school has allowed you to sit this exam again.${exam.pin_mode === "exam" ? "" : " Your old PIN is spent: use the new one you are given."}`} /> : null}
          {exam.instructions ? (
            <View style={{ gap: 6 }}>
              <Text style={tx.label}>Instructions</Text>
              <MathText text={exam.instructions} style={{ fontSize: 15.5, lineHeight: 23, color: colors.text }} />
            </View>
          ) : null}
          {!open ? (
            <Note text={exam.phase === "scheduled" ? `This exam opens ${whenText(exam.opens_at)}.` : "This exam is closed."} />
          ) : (
            <>
              {/* Return goes on: to the hall PIN when there are two boxes,
                  and from the last box it starts the exam, as Start does. */}
              {fields.pin ? <PinBox label={fields.pin} value={pin} onChange={setPin} invalid={Boolean(problem) && badBox !== "examPin"} testID="exam-pin"
                last={!fields.examPin} onSubmit={fields.examPin ? () => hallBox.current?.focus() : submit} /> : null}
              {fields.examPin ? <PinBox ref={hallBox} label={fields.examPin} value={examPin} onChange={setExamPin} invalid={Boolean(problem) && badBox !== "pin"} testID="exam-hall-pin"
                last onSubmit={submit} /> : null}
              {problem ? <ErrorBox message={problem} /> : null}
              <Button kind="primary" icon="play" label={start.isPending ? "Starting…" : "Start exam"} busy={start.isPending} onPress={submit} testID="exam-go" />
              {/* The one thing to know before the tap, in a line (UI text kept short). */}
              <Text style={tx.small}>The clock runs from Start, even with the app closed.</Text>
            </>
          )}
        </Card>
      </View>
    </Screen>
  );
}

/** The attempt is bound to the device that started it. Once an invigilator
 * presses Allow device move, the next start from this phone takes it over,
 * no PIN asked (docs/exams.md, "Another device"). Try again used to read the
 * paper again, which stays refused, so a pupil whose laptop died could never
 * carry on here (walkthrough 2026-11-14). Continue here is that start; not
 * yet allowed, it shows the same refusal. */
function OtherDevice({ id, deviceKey: key, message }: { id: number; deviceKey: string; message: string }) {
  const st = useSt();
  const tx = useText();
  const qc = useQueryClient();
  const take = useMutation({
    mutationFn: () => exams.start(id, key, { pin: "" }),
    onSuccess: (paper) => qc.setQueryData(examKeys.paper(id), paper),
  });
  return (
    <Screen title="Exam" testID="exam-other-device">
      <Card style={[st.card, { gap: 12 }]}>
        <Text style={tx.h2}>This exam is running on another device</Text>
        <Text style={tx.muted}>Only answers saved to the server move with you. If the other device still works, reconnect it and wait for All saved before switching.</Text>
        <Text style={tx.muted}>Ask the invigilator to let it continue here. When they have, press Continue here.</Text>
        {/* Not allowed yet is the same refusal: said as what to do. */}
        {take.error ? (take.error.message === message
          ? <Note tone="warn" text="The move has not been allowed yet. Ask the invigilator, then press Continue here again." />
          : <ErrorBox message={take.error.message} />) : null}
        <Button kind="primary" icon="play" label={take.isPending ? "Continuing…" : "Continue here"} busy={take.isPending} onPress={() => take.mutate()} testID="exam-continue-here" />
      </Card>
    </Screen>
  );
}

/** An exam the app does not run (Safe Exam Browser's, or one that uses the
 * camera): which it is and where it is sat instead. No PIN box, no Start. */
function NotHere({ title, line, not }: { title: string; line?: string; not: NonNullable<ReturnType<typeof notInApp>> }) {
  const st = useSt();
  const colors = useColors();
  const tx = useText();
  return (
    <Screen title="Exam" testID={`exam-${not.why}`}>
      <Card style={[st.card, { gap: 10 }]}>
        <Text style={tx.h2}>{title}</Text>
        {line ? <Text style={tx.muted}>{line}</Text> : null}
        <View style={st.not}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name={not.why === "seb" ? "shield" : "camera"} size={20} color={colors.warnFg} />
            <Text style={st.notTitle}>{not.title}</Text>
          </View>
          <Text style={st.notText}>{not.reason}</Text>
        </View>
      </Card>
    </Screen>
  );
}

function Fact({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const st = useSt();
  const colors = useColors();
  const tx = useText();
  return (
    <View style={st.fact}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        <Icon name={icon} size={14} color={colors.muted} />
        <Text style={tx.label}>{label}</Text>
      </View>
      <Text style={st.factValue}>{value}</Text>
    </View>
  );
}

/** A PIN box: large, monospaced and spaced out, so a slip's eight
 * characters read the same on the screen as on the paper. In capitals: the
 * keyboard starts in them (autoCapitalize), and letters that still come in
 * small (a hardware keyboard, a paste; the cloud test typed "fw7p") are
 * made capitals, as PINs are printed. The API matches without regard to
 * case or dashes all the same. */
function PinBox({ label, value, onChange, invalid, testID, last, onSubmit, ref }: {
  label: string; value: string; onChange: (v: string) => void; invalid: boolean; testID: string;
  last: boolean; onSubmit: () => void; ref?: Ref<TextInput>;
}) {
  const st = useSt();
  const colors = useColors();
  const tx = useText();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="key" size={14} color={colors.muted} />
        <Text style={tx.label}>{label}</Text>
      </View>
      <TextInput ref={ref} value={value} onChangeText={(v) => onChange(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} autoComplete="off"
        spellCheck={false} maxLength={20}
        // Android: Gboard's suggestions hold a word "being composed", and a
        // value changed under it (the capitals) came back doubled; this
        // keyboard has no suggestions. Letters and digits both, as PINs.
        keyboardType={Platform.OS === "android" ? "visible-password" : "default"} returnKeyType={last ? "go" : "next"} submitBehavior={last ? "blurAndSubmit" : "submit"} onSubmitEditing={onSubmit}
        style={[st.pin, invalid && { borderColor: colors.danger }]} accessibilityLabel={label} testID={testID} />
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  card: { marginHorizontal: gutter, gap: 14 },
  facts: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
  fact: { width: "50%", gap: 3, paddingRight: 8 },
  factValue: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  not: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnBd },
  notTitle: { flex: 1, color: colors.warnFg, fontSize: 15.5, fontWeight: "800" },
  notText: { color: colors.text, fontSize: 14.5, lineHeight: 21 },
  pin: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 56, fontSize: 22, letterSpacing: 4, fontWeight: "700", color: colors.text, backgroundColor: colors.input, fontFamily: "monospace" },
}));
