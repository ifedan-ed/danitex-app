// The person's side of a live chat with support, as a hook: kept on the
// phone (so Ike reopens on it), polled while it is open (lib
// help.ts pollEvery: often in front, rarely behind), and the three things
// the person can do: write, ask to be emailed instead while waiting, leave.
//
// The chat is the person's, not the phone's: signing out removes what is
// kept (LIVE_CHAT_KEY is one of lib/wipe.ts's), and the hook lets go of
// the key and the conversation as soon as nobody is signed in, so neither
// can be read, polled or written back by a screen still on its way out.
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { api } from "@/api/client";
import { useSession } from "@/lib/session";
import { lastID, LIVE_CHAT_KEY, mergeMessages, pollEvery, type LiveChat, type LiveMessage } from "./help";

type ChatAnswer = { status: LiveChat["status"]; messages?: LiveMessage[] | null };

export function useLiveChat() {
  // What the hook holds, and what it gives out: nothing once nobody is
  // signed in, so the effects below stop polling and remove the kept key.
  const [held, setChat] = useState<LiveChat | null>(null);
  const { signedIn } = useSession();
  const chat = signedIn ? held : null;
  const [ready, setReady] = useState(false);
  // The last message seen, for the poll's timer (its closure would hold an
  // older chat); written in an effect, read only in the poll.
  const after = useRef(0);
  useEffect(() => { after.current = chat ? lastID(chat.messages) : 0; }, [chat]);

  // The chat this phone was in, if any (cleared once ended and seen).
  useEffect(() => {
    AsyncStorage.getItem(LIVE_CHAT_KEY)
      .then((s) => { if (s) setChat(JSON.parse(s) as LiveChat); })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (chat && chat.status !== "ended") AsyncStorage.setItem(LIVE_CHAT_KEY, JSON.stringify({ ...chat, messages: [] })).catch(() => {});
    else AsyncStorage.removeItem(LIVE_CHAT_KEY).catch(() => {});
  }, [chat, ready]);

  const took = useCallback((out: ChatAnswer) => {
    setChat((c) => (c ? { ...c, status: out.status, messages: mergeMessages(c.messages, out.messages ?? []) } : c));
  }, []);

  const headers = (c: LiveChat) => ({ "X-Chat-Key": c.key });
  const ref = chat?.reference;
  const ended = chat?.status === "ended";
  useEffect(() => {
    if (!chat || ended) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const c = chat;
    const tick = async () => {
      try {
        took(await api.get("/api/v1/help/chats/{reference}", { params: { reference: c.reference }, query: { after: after.current }, headers: headers(c) }) as ChatAnswer);
      } catch {
        // A missed poll is tried again at the next.
      }
      if (live) timer = setTimeout(tick, pollEvery(AppState.currentState === "active"));
    };
    timer = setTimeout(tick, 1000);
    return () => { live = false; clearTimeout(timer); };
    // One poller per chat, restarted only when it ends or another begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, ended]);

  const say = useCallback(async (body: string) => {
    if (!chat) return;
    took(await api.post("/api/v1/help/chats/{reference}/messages", { body, after: after.current }, { params: { reference: chat.reference }, headers: headers(chat) }) as ChatAnswer);
  }, [chat, took]);
  const emailInstead = useCallback(async () => {
    if (!chat) return null;
    const out = await api.post("/api/v1/help/chats/{reference}/email", {}, { params: { reference: chat.reference }, headers: headers(chat) });
    setChat((c) => (c ? { ...c, status: "ended" } : c));
    return out;
  }, [chat]);
  const leave = useCallback(async () => {
    if (!chat) return;
    took(await api.post("/api/v1/help/chats/{reference}/end", {}, { params: { reference: chat.reference }, headers: headers(chat) }) as ChatAnswer);
  }, [chat, took]);

  return { chat, ready, start: (reference: string, key: string) => setChat({ reference, key, status: "waiting", messages: [] }), say, emailInstead, leave, forget: () => setChat(null) };
}
