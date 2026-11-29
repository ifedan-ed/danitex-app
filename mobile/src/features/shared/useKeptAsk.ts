// The Ike conversation, kept on the phone so closing Ike
// (or the app) and coming back carries on where it was, as the website's
// panel does across a tab (web/src/help/help.ts, loadConversation). The
// rules for what is kept are pure (help.ts readAsk/writeAsk); this hook
// only reads it once and writes each change.
//
// It is the person's conversation: signing out removes the key (lib/wipe.ts
// PERSONAL), and nothing is written back once nobody is signed in, so an
// answer that lands after a sign-out cannot put it back on the phone.
import { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { useSession } from "@/lib/session";
import { ASK_KEY, emptyAsk, readAsk, writeAsk, type KeptAsk } from "./help";

export function useKeptAsk() {
  const { signedIn } = useSession();
  const [held, setHeld] = useState<KeptAsk>(emptyAsk);
  const [ready, setReady] = useState(false);
  // The latest conversation, for changes made after an await (an answer
  // arriving), which would otherwise build on the one they started from.
  const latest = useRef<KeptAsk>(emptyAsk);
  const signed = useRef(signedIn);
  useEffect(() => { signed.current = signedIn; }, [signedIn]);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(ASK_KEY)
      .then((raw) => { if (live) { latest.current = readAsk(raw, Date.now()); setHeld(latest.current); } })
      .catch(() => {})
      .finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);

  /** Change the conversation (from the latest one) and keep the result. */
  const keep = useCallback((change: (c: KeptAsk) => KeptAsk) => {
    const next = change(latest.current);
    latest.current = next;
    setHeld(next);
    if (!signed.current) return;
    const s = writeAsk(next, Date.now());
    (s ? AsyncStorage.setItem(ASK_KEY, s) : AsyncStorage.removeItem(ASK_KEY)).catch(() => {});
  }, []);

  return { conv: signedIn ? held : emptyAsk, ready, keep };
}
