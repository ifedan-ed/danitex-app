// One conversation with the tutor: the messages so far, the answer being
// written as it streams in (tutorStream.ts), what its tools made under its
// words, and the box at the bottom with the camera and the microphone. The
// saved thread is read again once an answer is done, so what is shown is
// what was stored.
//
// Two places use it, as the website's ChatPanel is used twice: the Tutor
// tab's conversation screen (tutor/[id].tsx), and the "Ask about this" sheet
// (AskTutor.tsx), where there is no conversation until the first message
// (`start` makes one) and the box starts filled in with what the learner was
// reading (`about`), sent with that first message only.
//
// It holds no room for the keyboard itself: the screen's KeyboardRoom, or
// the Sheet's own (a Modal is a window of its own), does that around it.
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { TutorMessage, TutorPart } from "@/api/learn";
import { api, plainMessage } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Button, Chip, ErrorBox, Loading, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { bodyOf, prefill, type About } from "./ask";
import { CopyAnswer, hasCopyableParts } from "./CopyAnswer";
import { TutorPartView } from "./TutorParts";
import { applyEvent, askTutor, Cut, cutMessage, startDraft, type Ask, type Draft } from "./tutorStream";
import { useVoice } from "./useVoice";
import { sizeText } from "./tutorAttach";
import { useTutorPicture } from "./useTutorPicture";
import { useThreadScroll } from "./useThreadScroll";
import { nearLimit, starterText, starters } from "../../../../web/src/tutor/starters";
// The website's own hold-back, read across the repo as starters is.
import { readyText } from "../../../../web/src/tutor/holdBack";

export const threadKey = (id: number) => ["tutor", "thread", id];

export function TutorChat({ id, start, onStarted, about, header, bottom, inline = false, jumpRef }: {
  /** The conversation, or null until `start` makes one. */
  id: number | null;
  start?: () => Promise<number>;
  /** The new conversation, once its first answer is saved. */
  onStarted?: (id: number) => void;
  about?: About | null;
  /** Kept above the messages (the sheet's question card). */
  header?: ReactNode;
  /** Space under the box: the phone's home bar on a screen; a sheet adds its own. */
  bottom: number;
  /** Problems written under the messages rather than toasted: a toast is
   * drawn under a Modal on an iPhone, where the sheet would hide it. */
  inline?: boolean;
  /** Set to a function that brings one of the learner's questions into
   * view: the conversation screen's "What you asked" (turns.ts) uses it. */
  jumpRef?: MutableRefObject<((messageId: number) => void) | null>;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const thread = useQuery({ queryKey: threadKey(id ?? 0), queryFn: () => api.get("/api/v1/tutor/conversations/{id}", { params: { id: id ?? 0 } }), enabled: id !== null && id > 0 });
  const status = useQuery({ queryKey: ["tutor", "status"], queryFn: () => api.get("/api/v1/tutor") });
  // What the learner was reading goes with the first message only; the ✕ on
  // its card lets them ask about something else instead.
  const [pending, setPending] = useState<About | null>(about ?? null);
  const [box, setBox] = useState(about ? prefill(about) : "");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const max = status.data?.max_message_chars ?? 4000;
  const say = useCallback((m: string) => (inline ? setProblem(m) : toast(m, { error: true })), [inline, toast]);
  // The largest file this server takes (GET /site, limits), as the website reads it.
  const site = useQuery({ queryKey: ["site"], queryFn: () => api.get("/api/v1/site"), staleTime: 60 * 60_000 });
  // The conversation, made the first time something is sent to it (a
  // question or a picture, whichever comes first), once however many race.
  const made = useRef<number | null>(null);
  const making = useRef<Promise<number> | null>(null);
  const conversation = useCallback(async () => {
    if (id !== null) return id;
    if (made.current !== null) return made.current;
    if (!start) throw new Error("No conversation to send to.");
    making.current ??= start().then((c) => { made.current = c; return c; }).finally(() => { making.current = null; });
    return making.current;
  }, [id, start]);
  const picture = useTutorPicture(conversation, site.data?.limits?.tutor_max_upload_bytes ?? 0, say);
  // Camera or library: the iPhone's own action sheet, Android's dialog.
  const choosePicture = () => {
    const options = ["Take a photo", "Choose from photos", "Cancel"];
    const pick = (i: number) => { if (i === 0) picture.attach("camera"); else if (i === 1) picture.attach("library"); };
    if (Platform.OS === "ios") ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2, title: "Attach a picture of the question" }, pick);
    else if (Platform.OS === "web") picture.attach("library");
    else Alert.alert("Attach a picture", "Of the question, a diagram or your working.", [
      { text: "Take a photo", onPress: () => pick(0) }, { text: "Choose from photos", onPress: () => pick(1) }, { text: "Cancel", style: "cancel" }]);
  };

  const voice = useVoice(
    useCallback((t: string) => setBox((x) => (x ? `${x} ${t}` : t)), []),
    say,
  );

  // How the thread scrolls (useThreadScroll.ts): an asked question is put
  // at the top with its answer written under it, the thread not following
  // the words; opening lands on the latest exchange.
  const place = useThreadScroll(scroll, id === null || thread.isSuccess);

  // Where each stored message is drawn in the thread, kept without drawing
  // again, so a question picked from the contents is scrolled to directly.
  const placed = useRef(new Map<number, number>());
  useEffect(() => {
    if (!jumpRef) return;
    jumpRef.current = (messageId) => {
      const y = placed.current.get(messageId);
      if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
    };
    return () => { jumpRef.current = null; };
  }, [jumpRef]);

  // One question in flight at a time. The ref is the guard: state is only
  // seen on the next render, so two quick taps on Send (the owner's "Yes do",
  // sent twice) both passed a check of `draft` alone.
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  // What was last sent, for Try again: the same body, which the API answers
  // without storing the question a second time (internal/api/tutor.go, ask).
  const lastAsk = useRef<{ body: Ask; label: string } | null>(null);
  const canSend = (!!box.trim() || !!picture.pending) && !busy && !picture.busy;

  /** Sends one question and shows its answer as it streams. */
  const run = async (body: Ask, label: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setProblem(null);
    lastAsk.current = { body, label };
    let d = startDraft(label);
    place.pin();
    setDraft(d);
    let conv: number | null = id ?? made.current;
    try {
      // The conversation is made only when there is something to put in it,
      // so opening the sheet and closing it leaves nothing in the list.
      conv = await conversation();
      await askTutor(conv, body, (e) => { d = applyEvent(d, e); setDraft(d); });
      setPending(null);
      if (!d.error) lastAsk.current = null;
    } catch (e) {
      // Always a plain sentence: a refusal's own (the API's words), or what
      // did not happen when the answer was cut off; never the phone's.
      d = { ...d, working: null, error: e instanceof Cut ? cutMessage(d) : plainMessage(e, cutMessage(d)) };
      setDraft(d);
    }
    try {
      if (conv !== null && conv !== id) {
        // A new conversation is read before it is handed over, so the sheet
        // goes from the streamed answer to the stored one without a blank.
        const c = conv;
        await qc.prefetchQuery({ queryKey: threadKey(c), queryFn: () => api.get("/api/v1/tutor/conversations/{id}", { params: { id: c } }) });
      } else if (conv !== null) await qc.invalidateQueries({ queryKey: threadKey(conv) });
      qc.invalidateQueries({ queryKey: ["tutor", "status"] });
      qc.invalidateQueries({ queryKey: ["tutor", "conversations"] });
    } finally {
      if (!d.error) setDraft(null);
      inFlight.current = false;
      setBusy(false);
    }
    // Handed over once the answer is saved: switching mid-stream would load
    // the thread before it is stored.
    if (conv !== null && conv !== id) onStarted?.(conv);
  };

  const send = () => {
    const content = box.trim();
    // A picture alone is a question too ("what is this?"): the API allows
    // empty words with an attachment.
    if (!canSend || inFlight.current) return;
    const attachment = picture.pending?.attachment.id;
    const carried = pending;
    setBox("");
    picture.sent();
    void run({ content, ...(carried ? bodyOf(carried) : {}), ...(attachment ? { attachment_id: attachment } : {}) }, content || "(a picture)");
  };

  const again = () => {
    if (lastAsk.current) void run(lastAsk.current.body, lastAsk.current.label);
  };

  const messages = thread.data?.messages ?? [];
  // The answer as far as it can be drawn (web/src/tutor/holdBack.ts): while
  // it streams, a half-written formula, bold phrase, link or table waits
  // until it closes instead of flashing as raw syntax; once it is done (or
  // stopped by an error), all of it.
  const shown = !draft ? "" : draft.finished || draft.error ? draft.text : readyText(draft.text);
  const lastAsked = [...messages].reverse().find((m) => m.role === "user")?.id;
  const loading = id !== null && thread.isPending;
  return (
    <>
      {header}
      {loading ? <Loading /> : thread.error ? <ErrorBox message={plainMessage(thread.error)} onRetry={() => thread.refetch()} /> : (
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={st.list} keyboardShouldPersistTaps="handled" testID="tutor-thread"
          onLayout={place.onLayout} onContentSizeChange={place.onContentSizeChange}>
          {messages.length === 0 && !draft && !pending ? (
            <View style={st.hello}>
              <Icon name="sparkles" size={30} color={b.primary} />
              <Text style={[text.h2, { textAlign: "center" }]}>What shall we work on?</Text>
              <Text style={[text.muted, { textAlign: "center" }]}>Ask a question, paste one from a past paper, or tap the microphone and say it.</Text>
              {/* The website's four starting points: a tap puts one in the
                  box to finish, rather than sending a half sentence. */}
              <View style={st.starters}>
                {starters.map((t) => <Chip key={t} label={t} onPress={() => setBox(starterText(t))} testID="tutor-starter" />)}
              </View>
            </View>
          ) : null}
          {messages.map((m) => (
            <View key={m.id} onLayout={(e) => {
              placed.current.set(m.id, e.nativeEvent.layout.y);
              // The latest saved question is the one a reopened thread lands
              // on, and the one kept at the top once a new answer is saved.
              if (m.id === lastAsked) place.onQuestionLayout(e);
            }}><Bubble m={m} /></View>
          ))}
          {draft ? (
            <>
              {/* The question being answered, unless the saved thread shows
                  it already (read again after a failed answer, or a retry
                  of a question that was stored): never two of one question. */}
              {draft.asked && messages.some((m) => m.id === draft.asked!.id) ? null
                : !draft.asked && messages.length > 0 && isRetryOf(messages[messages.length - 1], draft.question) ? null
                  : <View onLayout={place.onQuestionLayout}><Bubble m={draft.asked ?? { id: -1, role: "user", content: draft.question, created_at: "", parts: [] }} /></View>}
              <View style={[st.bubble, st.them]}>
                {shown ? <MathText text={shown} style={st.msg} /> : null}
                {draft.parts.map((p, i) => <TutorPartView key={i} part={p} />)}
                {draft.working || (!shown && !draft.error) ? (
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                    <ActivityIndicator color={b.primary} size="small" />
                    <Text style={text.small}>{draft.working ?? "Thinking…"}</Text>
                  </View>
                ) : null}
                {draft.error ? (
                  <View style={{ gap: 8, alignItems: "flex-start" }}>
                    <Text style={{ color: colors.dangerFg }} testID="tutor-error">{draft.error}</Text>
                    {!busy ? <Button small icon="refresh" label="Try again" onPress={again} testID="tutor-again" /> : null}
                  </View>
                ) : null}
              </View>
            </>
          ) : null}
          {problem ? <Text style={{ color: colors.dangerFg }} testID="tutor-problem">{problem}</Text> : null}
          {/* Room under the newest exchange so its question can sit at the
              top while a short answer is written (useThreadScroll.ts). The
              negative margin takes back the list's gap, so at no height
              the thread ends where it always did. */}
          <View style={{ height: place.spacer, marginTop: -12 }} testID="tutor-spacer" />
        </ScrollView>
      )}
      {pending?.quote ? (
        <View style={st.held} testID="tutor-about">
          <Icon name="chat" size={18} color={colors.muted} />
          <View style={{ flex: 1 }}><MathText text={pending.quote} style={st.quote} /></View>
          <Pressable onPress={() => setPending((p) => (p?.questionId ? { ...p, quote: undefined } : null))} accessibilityRole="button"
            accessibilityLabel="Ask about something else" hitSlop={8}><Icon name="x" size={20} color={colors.muted} /></Pressable>
        </View>
      ) : null}
      {picture.pending ? (
        <View style={st.held} testID="tutor-attached">
          <Image source={{ uri: picture.pending.preview }} style={st.thumb} contentFit="cover" accessibilityLabel="The picture you attached" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: colors.text }}>{`Picture attached · ${sizeText(picture.pending.attachment.bytes)}`}</Text>
            <Text style={text.small} numberOfLines={2}>{picture.pending.attachment.note}</Text>
          </View>
          <Pressable onPress={picture.remove} accessibilityRole="button" accessibilityLabel="Remove the picture" hitSlop={8}><Icon name="x" size={20} color={colors.muted} /></Pressable>
        </View>
      ) : null}
      {nearLimit(box.length, max) ? <Text style={st.count} testID="tutor-count">{`${box.length}/${max}`}</Text> : null}
      <View style={[st.composer, { paddingBottom: bottom }]}>
        {/* A picture can be the first thing sent: the conversation is made
            for it then (the website's sheet waits for a second question). */}
        {id !== null || start ? (
          <Pressable onPress={choosePicture} disabled={picture.busy || busy || !!picture.pending} accessibilityRole="button"
            accessibilityLabel="Attach a picture" style={[st.round, { backgroundColor: colors.well }]} testID="tutor-attach">
            {picture.busy ? <ActivityIndicator color={b.primary} /> : <Icon name="camera" size={20} color={picture.pending ? colors.subtle : colors.text} />}
          </Pressable>
        ) : null}
        {voice.available ? (
          <Pressable onPress={voice.toggle} disabled={voice.state === "writing" || busy} accessibilityRole="button"
            accessibilityLabel={voice.state === "recording" ? "Stop recording" : "Ask out loud"}
            style={[st.round, voice.state === "recording" ? { backgroundColor: colors.danger } : { backgroundColor: colors.well }]} testID="tutor-voice">
            {voice.state === "writing" ? <ActivityIndicator color={b.primary} /> : <Icon name={voice.state === "recording" ? "x" : "mic"} size={20} color={voice.state === "recording" ? colors.onDanger : colors.text} />}
          </Pressable>
        ) : null}
        <TextInput value={box} onChangeText={setBox} placeholder={voice.state === "recording" ? "Listening… tap to stop" : "Ask the tutor"} placeholderTextColor={colors.subtle}
          multiline maxLength={max} style={st.input} accessibilityLabel="Your question" testID="tutor-box" />
        <Pressable onPress={send} disabled={!canSend} accessibilityRole="button" accessibilityLabel="Send"
          style={[st.round, { backgroundColor: canSend ? b.primary : colors.pressed }]} testID="tutor-send">
          <Icon name="send" size={19} color={canSend ? b.onPrimary : colors.subtle} />
        </Pressable>
      </View>
    </>
  );
}

/** The thread's last message is the question being tried again (it was
 * stored before the answer failed). */
function isRetryOf(m: TutorMessage, question: string): boolean {
  return m.role === "user" && m.content === question;
}

/** One message of the tutor chat. Exported for the test builds' text
 * screen (app/e2e-richtext.tsx), whose walkthrough checks that a bubble,
 * which takes its words' width, shows them. */
export function Bubble({ m }: { m: TutorMessage }) {
  const b = useBrand();
  const st = useSt();
  const mine = m.role === "user";
  const parts = (m.parts ?? []) as TutorPart[];
  return (
    <View style={[st.bubble, mine ? [st.me, { backgroundColor: b.primary }] : st.them]}>
      {/* The learner's own words often hold maths too ("$\frac{1}{2}$"):
          drawn the same way as the tutor's, in the bubble's own text colour.
          Both are selectable in part (a long press); a tutor answer also
          has Copy for the whole of it, in words, with the worked maths and
          practice question drawn under it. */}
      <MathText text={m.content} style={mine ? [st.msg, { color: b.onPrimary }] : st.msg} linkColour={mine ? b.onPrimary : undefined} selectable fit />
      {parts.map((p, i) => <TutorPartView key={i} part={p} />)}
      {!mine && (m.content.trim() || hasCopyableParts(parts)) ? <CopyAnswer text={m.content} parts={parts} /> : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  list: { padding: gutter, gap: 12, paddingBottom: 24 },
  hello: { alignItems: "center", gap: 8, padding: 30 },
  starters: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 8 },
  count: { alignSelf: "flex-end", color: colors.muted, fontSize: 12.5, paddingHorizontal: 16, paddingBottom: 2, fontVariant: ["tabular-nums"] },
  bubble: { borderRadius: 18, padding: 12, gap: 10, maxWidth: "92%" },
  me: { alignSelf: "flex-end", borderBottomRightRadius: 6 },
  them: { alignSelf: "flex-start", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 6, width: "92%" },
  msg: { fontSize: 16, lineHeight: 23, color: colors.text },
  quote: { fontSize: 14.5, lineHeight: 20, color: colors.muted },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 10, backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  input: { flex: 1, minHeight: 44, maxHeight: 140, borderRadius: 22, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: colors.text },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  held: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 12, marginBottom: 6, padding: 8, borderRadius: 14,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.well },
}));
