// Ike: the help centre's assistant, as the website's chat
// (web/src/help/Ike.tsx). Each answer cites the articles it used.
// When it says a person should take over (or the learner asks for one), a
// short form passes the conversation to danitex's support. With somebody
// from support online the person may chat with them here and now (the live
// chat, features/shared/useLiveChat: support answers from the help desk on
// the website); otherwise the reply comes by email. The conversation is
// kept on the phone (features/shared/useKeptAsk), as the website keeps it
// in the tab, so closing Ike does not lose it; the button in the
// header starts a new one, as the website's does; in a live chat it asks
// first and ends the chat, so support is not left waiting on nobody. Once
// a person will answer by email (or a live chat has ended) the box writes
// to that request, each message marked "Sent to the team", as the
// website's AddToRequest.
//
// There is no robot check here (the owner, 2026-11-12: no Turnstile anywhere
// in the phone apps). The app is always signed in, and a signed-in person
// is never asked for one (docs/help-centre.md, "A signed-in person needs
// none"). The one sign-in that stands for nobody is the School app's demo
// session, whose account anybody is handed: the API offers it no Ask
// danitex (status `assistant` false), so this screen says so there and the
// Help screen shows the articles only.
import { useEffect, useRef, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Button, Card, Empty, Loading, Note, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSession } from "@/lib/session";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { emptyAsk, historyOf, reasonText, type AddTo, type ChatItem, type HandoverReason, type LiveChat } from "@/features/shared/help";
import { useKeptAsk } from "@/features/shared/useKeptAsk";
import { useLiveChat } from "@/features/shared/useLiveChat";

export default function Ask() {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const insets = useSafeAreaInsets();
  const { demo } = useSession();
  const status = useQuery({ queryKey: ["help", "status"], queryFn: () => api.get("/api/v1/help/status") });
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get("/api/v1/auth/me") });
  const { conv, ready, keep } = useKeptAsk();
  const { items, handover, sent } = conv;
  // A request passed on by email; with the chat key the hand-off gave, the
  // learner can go on writing to it.
  const setSent = (reference: string, key?: string) => keep((c) => ({ ...c, sent: reference, ...(key ? { to: { reference, key }, added: [] } : {}) }));
  const [box, setBox] = useState("");
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const live = useLiveChat();
  const chatOpen = !!live.chat && live.chat.status !== "ended";
  // An ended live chat becomes a request to write to, kept with the
  // conversation: the chat's own record is let go of once it has ended.
  const endedRef = live.chat?.status === "ended" ? live.chat.reference : "";
  useEffect(() => {
    if (endedRef && live.chat && !conv.to) keep((c) => ({ ...c, to: { reference: live.chat!.reference, key: live.chat!.key }, added: [] }));
    // Only when a chat ends; the conversation's own changes need not re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endedRef]);
  const addTo: AddTo | null = conv.to ?? null;
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); }, [items.length, handover, sent, live.chat?.messages.length, live.chat?.status]);
  const [chatProblem, setChatProblem] = useState("");
  // In a live chat the box writes to support; otherwise it asks danitex.
  // After the hand-off it writes to the request (the team is emailed it).
  const send = async () => {
    if (!chatOpen && !addTo) return ask(box);
    const body = box.trim();
    if (!body || busy) return;
    setBusy(true); setChatProblem("");
    try {
      if (chatOpen) await live.say(body);
      else if (addTo) {
        await api.post("/api/v1/help/chats/{reference}/messages", { body, after: 0 }, { params: { reference: addTo.reference }, headers: { "X-Chat-Key": addTo.key } });
        keep((c) => ({ ...c, added: [...(c.added ?? []), body] }));
      }
      setBox("");
    } catch (e) { setChatProblem((e as Error).message); }
    setBusy(false);
  };

  const ask = async (question: string, person = false) => {
    const q = question.trim();
    if (!q || busy) return;
    // Each change builds on the latest conversation (keep), so the answer
    // lands after the question even though the screen drew in between.
    const add = (it: ChatItem, h?: { reason: HandoverReason; summary: string }) => keep((c) => ({ ...c, items: [...c.items, it], handover: h ?? c.handover }));
    add({ kind: "you", text: q }); setBox(""); setBusy(true);
    try {
      const a = await api.post("/api/v1/help/ask", { question: q, history: historyOf(items), person, page: "app" });
      add({ kind: "bot", text: a.answer, cited: a.cited ?? [], offer: a.offer_person }, a.handover ? { reason: a.status as HandoverReason, summary: a.summary } : undefined);
    } catch (e) {
      add({ kind: "bot", text: (e as Error).message });
    }
    setBusy(false);
  };
  // A new conversation, as the website's button starts one. In a live
  // chat it asks first and ends the chat properly (the website's
  // EndChatFirst): dropping it silently would leave support waiting on
  // someone who has gone, holding a place in the queue.
  const startAfresh = () => { keep(() => emptyAsk); live.forget(); setChatProblem(""); setBox(""); };
  const endThenAfresh = () => live.leave().then(startAfresh, (e: Error) => setChatProblem(e.message));
  const restart = () => {
    if (!chatOpen) { startAfresh(); return; }
    const title = "Starting again ends your live chat with support.";
    if (Platform.OS === "web") { if (globalThis.confirm?.(title) ?? true) void endThenAfresh(); return; }
    Alert.alert(title, undefined, [
      { text: "Keep the chat", style: "cancel" },
      { text: "End the chat and start again", style: "destructive", onPress: () => void endThenAfresh() },
    ]);
  };
  const again = items.length > 0 && !busy ? (
    <Pressable onPress={restart} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Start a new conversation" hitSlop={4} testID="ask-restart">
      <Icon name="reset" size={21} color={colors.text} />
    </Pressable>
  ) : null;

  if (status.isPending || !ready) return <Screen title="Ike"><Loading /></Screen>;
  if (!status.data?.assistant) {
    return (
      <Screen title="Ike">
        {demo
          ? <Empty icon="help" title="Ike is not part of the demo in the app" text="The help articles are, under Help. To try Ike, open the demo school in a web browser." />
          : <Empty icon="help" title="Ike is not available right now" text="The help articles are, under Help." />}
      </Screen>
    );
  }

  return (
    <Screen title="Ike" scroll={false} right={again}>
      <KeyboardRoom>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: gutter, gap: 12 }} keyboardShouldPersistTaps="handled">
          {items.length === 0 ? (
            <View style={{ alignItems: "center", gap: 8, padding: 24 }}>
              <Icon name="sparkles" size={30} color={b.primary} />
              <Text style={[text.h2, { textAlign: "center" }]}>How can we help?</Text>
              <Text style={[text.muted, { textAlign: "center" }]}>Ask about using danitex: signing in, practice, results, fees. Answers come from our help articles.</Text>
            </View>
          ) : null}
          {items.map((it, i) => (
            <View key={i} style={[st.bubble, it.kind === "you" ? [st.me, { backgroundColor: b.primary }] : st.them]}>
              {it.kind === "you" ? <Text style={{ color: b.onPrimary, fontSize: 16 }}>{it.text}</Text> : <MathText text={it.text} style={{ fontSize: 16, lineHeight: 23 }} selectable />}
              {(it.cited ?? []).map((c) => (
                <Pressable key={c.slug} onPress={() => router.push(`/help/article/${c.slug}`)} accessibilityRole="link" style={st.cite}>
                  <Icon name="doc" size={16} color={b.primary} /><Text style={{ color: b.primary, fontWeight: "600", flex: 1 }}>{c.title}</Text>
                </Pressable>
              ))}
              {it.offer && i === items.length - 1 && !handover ? <Button small label="Talk to a person" icon="users" onPress={() => ask("I would like to talk to a person.", true)} /> : null}
            </View>
          ))}
          {busy ? <Text style={text.small}>Looking it up…</Text> : null}
          {handover && !sent && !live.chat ? (
            <HandoverForm reason={handover.reason} summary={handover.summary} items={items} defaultName={me.data?.name ?? ""} defaultEmail={me.data?.email ?? ""}
              live={!!status.data?.live} onSent={setSent} onChat={live.start} />
          ) : null}
          {live.chat ? <LiveChatView chat={live.chat} onEmail={async () => { const k = live.chat?.key; try { const o = await live.emailInstead(); if (o) setSent(o.reference, k); } catch (e) { setChatProblem((e as Error).message); } }}
            onLeave={() => live.leave().catch((e) => setChatProblem((e as Error).message))} /> : null}
          {chatProblem ? <Text style={{ color: colors.dangerFg }}>{chatProblem}</Text> : null}
          {sent ? <Note tone="ok" text={`Passed to our support team (reference ${sent}). They will reply by email.`} /> : null}
          {addTo ? (conv.added ?? []).map((t, i) => (
            <View key={`added-${i}`} style={{ gap: 4 }}>
              <View style={[st.bubble, st.me, { backgroundColor: b.primary }]}><Text style={{ color: b.onPrimary, fontSize: 16 }}>{t}</Text></View>
              <Text style={[text.small, { alignSelf: "flex-end" }]}>Sent to the team</Text>
            </View>
          )) : null}
        </ScrollView>
        {addTo || (!sent && (!live.chat || chatOpen)) ? (
          <View style={[st.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <TextInput value={box} onChangeText={setBox} placeholder={chatOpen ? "Write to support" : addTo ? "Write a message" : "Ask a question"} placeholderTextColor={colors.subtle} multiline style={st.input}
              maxLength={addTo && !chatOpen ? 4000 : undefined} accessibilityLabel={chatOpen || addTo ? "Your message to support" : "Your question"} onSubmitEditing={send} testID="ask-box" />
            <Pressable onPress={send} disabled={!box.trim() || busy} accessibilityRole="button" accessibilityLabel="Send" testID="ask-send"
              style={[st.round, { backgroundColor: box.trim() && !busy ? b.primary : colors.pressed }]}>
              <Icon name="send" size={19} color={box.trim() && !busy ? b.onPrimary : colors.subtle} />
            </Pressable>
          </View>
        ) : null}
      </KeyboardRoom>
    </Screen>
  );
}

function HandoverForm({ reason, summary, items, defaultName, defaultEmail, live, onSent, onChat }: {
  reason: HandoverReason; summary: string; items: ChatItem[]; defaultName: string; defaultEmail: string; live: boolean;
  onSent: (ref: string, key?: string) => void; onChat: (reference: string, key: string) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState("");
  const [school, setSchool] = useState("");
  const [line, setLine] = useState(summary);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const send = async (wantLive: boolean) => {
    setBusy(true); setError("");
    try {
      const r = await api.post("/api/v1/help/handover", { name: name.trim(), email: email.trim(), phone: phone.trim() || undefined, school: school.trim(),
        summary: line.trim(), reason, transcript: historyOf(items), live: wantLive });
      // Support may have gone offline between the status and the send:
      // the server then emails instead, and says so (live false).
      if (r.live && r.chat_key) onChat(r.reference, r.chat_key);
      else { if (wantLive) setOffline(true); onSent(r.reference, r.chat_key || undefined); }
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <Card style={{ gap: 10 }}>
      <Text style={st.formTitle}>Pass this to a person</Text>
      <Text style={text.muted}>{`${reasonText[reason]} ${live
        ? "Someone from our support team is online now: you can chat with them here."
        : "Nobody from our support team is online just now, so we will email you."}`}</Text>
      {offline ? <Note tone="warn" text="Our support team went offline just now, so your question was emailed instead." /> : null}
      {error ? <Text style={{ color: colors.dangerFg }}>{error}</Text> : null}
      <TextInput value={name} onChangeText={setName} placeholder="Your name" style={st.field} placeholderTextColor={colors.subtle} accessibilityLabel="Your name" />
      <TextInput value={email} onChangeText={setEmail} placeholder="Email for the reply" style={st.field} keyboardType="email-address" autoCapitalize="none" placeholderTextColor={colors.subtle} accessibilityLabel="Email" />
      <TextInput value={phone} onChangeText={setPhone} placeholder="Phone (if you'd like a call)" style={st.field} keyboardType="phone-pad" placeholderTextColor={colors.subtle} accessibilityLabel="Phone" />
      <TextInput value={school} onChangeText={setSchool} placeholder="Your school (if any)" style={st.field} placeholderTextColor={colors.subtle} accessibilityLabel="School" />
      <Text style={text.small}>What you need, in a line (Ike wrote it; change it if it is wrong)</Text>
      <TextInput value={line} onChangeText={setLine} maxLength={200} multiline style={[st.field, { height: 64, paddingTop: 12 }]} accessibilityLabel="What you need" />
      {live ? (
        <>
          <Button kind="primary" icon="chat" label="Chat with a person now" busy={busy} disabled={!name.trim() || !email.includes("@") || !line.trim()} onPress={() => send(true)} testID="handover-live" />
          <Button icon="mail" label="Email me instead" disabled={busy || !name.trim() || !email.includes("@") || !line.trim()} onPress={() => send(false)} />
        </>
      ) : (
        <Button kind="primary" icon="mail" label="Send to the team" busy={busy} disabled={!name.trim() || !email.includes("@") || !line.trim()} onPress={() => send(false)} />
      )}
    </Card>
  );
}

/** The live chat: the queue, then support's words and the person's, with
 * Email me instead while waiting and Leave the chat. */
function LiveChatView({ chat, onEmail, onLeave }: { chat: LiveChat; onEmail: () => void; onLeave: () => void }) {
  const b = useBrand();
  const st = useSt();
  const text = useText();
  return (
    <View style={{ gap: 10 }} accessibilityLabel="Live chat with support">
      {chat.status === "waiting" ? <Note text={`You're in the queue (${chat.reference}). Someone from our support team will be with you shortly; you can leave this screen and come back.`} /> : null}
      {chat.status === "active" ? <Text style={[text.small, { textAlign: "center" }]}>{`Chatting with support · ${chat.reference}`}</Text> : null}
      {chat.messages.map((m) => m.author === "system"
        ? <Text key={m.id} style={[text.small, { textAlign: "center" }]}>{m.body}</Text>
        : m.author === "support" ? (
          <View key={m.id} style={[st.bubble, st.them]}>
            <Text style={{ color: b.primary, fontWeight: "700", fontSize: 13.5 }}>{m.name || "danitex support"}</Text>
            <MathText text={m.body} style={{ fontSize: 16, lineHeight: 23 }} selectable />
          </View>
        ) : (
          <View key={m.id} style={[st.bubble, st.me, { backgroundColor: b.primary }]}><Text style={{ color: b.onPrimary, fontSize: 16 }}>{m.body}</Text></View>
        ))}
      {chat.status === "ended"
        ? <Note text={`The chat has ended. Your request ${chat.reference} stays open with our team, and its answer will be emailed to you.`} />
        : (
          <View style={{ flexDirection: "row", gap: 10, justifyContent: "center" }}>
            {chat.status === "waiting" ? <Button small icon="mail" label="Email me instead" onPress={onEmail} /> : null}
            <Button small icon="exit" label="Leave the chat" onPress={onLeave} />
          </View>
        )}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  bubble: { borderRadius: 18, padding: 12, gap: 8, maxWidth: "92%" },
  me: { alignSelf: "flex-end", borderBottomRightRadius: 6 },
  them: { alignSelf: "flex-start", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 6 },
  cite: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 10, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  input: { flex: 1, minHeight: 44, maxHeight: 140, borderRadius: 22, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: colors.text },
  headBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginRight: 4 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  field: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  // It had no colour of its own, so it took the system's black and vanished
  // on the dark card.
  formTitle: { color: colors.text, fontWeight: "700", fontSize: 16 },
}));
