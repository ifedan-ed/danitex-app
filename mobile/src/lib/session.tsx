// Who is signed in on this phone, and where.
//
// danitex Prep is signed in at danitex's own app address; danitex School at
// the school chosen first (lib/school.ts). The tokens belong to that address:
// a sign-in at Kings means nothing at Queens, so changing school is signing
// out first. What is kept: the access and refresh tokens in the Keychain /
// Keystore (lib/storage), and the chosen school beside them.
//
// Staying signed in until signing out (docs/core.md, App sessions): the
// refresh token lasts until this phone signs out or the server ends the
// family (a password reset, "sign out everywhere", the account removed);
// api/client.ts renews the access token as it runs out. Signing out ends the
// family on the server, forgets this phone's push token there, and wipes
// what this person left on the phone (onSignOut: the cache, unsent marks,
// packs, downloaded files, a help chat; lib/wipe.ts). A sign-in the server
// ended is forgotten the same way.
//
// A demo session (danitex School on the demo school, "Try the demo";
// docs/demo.md) is an access token alone, marked demo by the API: it lasts
// its hour and is not renewed, the account is shared by every visitor, so
// the phone is not registered for notices, and Exit demo forgets it here
// (there is no sign-in on the server to end). When it runs out the API's
// 401 signs the phone out (api/client.ts).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { api, configure, currentRefreshToken, isDemoToken, secondsLeft, type Tokens } from "@/api/client";
import { originOf, PLATFORM_HOST, VARIANT } from "./config";
import { dropKeptPushToken, forgetPushDevice, registerPushDevice } from "./push";
import type { School } from "./school";
import { readAtStartup } from "./readAtStartup";
import { load, remove, save } from "./storage";

type Session = {
  ready: boolean;
  restoreProblem?: { retry?: () => void };
  signedIn: boolean;
  /** Signed in as one of the demo school's made-up people ("Try the demo"). */
  demo: boolean;
  /** Where requests go: app.danitex.org, or the chosen school's address. */
  origin: string;
  /** The School app's school; null in Prep, and before one is chosen. */
  school: School | null;
  chooseSchool: (s: School | null) => Promise<void>;
  setSignedIn: (tokens: Tokens) => Promise<void>;
  /** Ends this phone's sign-in on the server too, then forgets it here. */
  signOut: () => Promise<void>;
};

const Ctx = createContext<Session | null>(null);

const KEYS = { access: "access", refresh: "refresh", school: "school" } as const;

function originFor(school: School | null): string {
  if (VARIANT === "prep") return originOf(PLATFORM_HOST);
  return school ? originOf(school.address) : "";
}

export function SessionProvider({ children, onSignOut }: { children: ReactNode; onSignOut?: () => Promise<void> }) {
  const [phase, setPhase] = useState<"opening" | "failed" | "retrying" | "ready">("opening");
  const ready = phase === "ready";
  const restoreProblem = useMemo(() => {
    if (phase === "failed") return { retry: () => setPhase("retrying") };
    if (phase === "retrying") return {};
  }, [phase]);
  const [signedIn, setSigned] = useState(false);
  const [demo, setDemo] = useState(false);
  const [school, setSchoolState] = useState<School | null>(null);
  // The school as just chosen, for a sign-in finishing in the same tick
  // (the state is only read on the next render).
  const schoolNow = useRef<School | null>(null);
  const setSchool = useCallback((s: School | null) => { schoolNow.current = s; setSchoolState(s); }, []);
  const origin = originFor(school);

  const keep = useCallback((t: Tokens) => {
    save(KEYS.access, t.access).catch(() => {});
    if (t.refresh) save(KEYS.refresh, t.refresh).catch(() => {});
  }, []);

  // Forgetting leaves nothing of that person's for whoever signs in next:
  // the tokens (in api/client too, so a reply still on its way cannot save
  // them back) and the cached screens.
  const forget = useCallback(async (keepOrigin: string) => {
    configure({ origin: keepOrigin, tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} });
    setSigned(false);
    setDemo(false);
    await Promise.all([remove(KEYS.access), remove(KEYS.refresh), dropKeptPushToken()]);
    await onSignOut?.();
  }, [onSignOut]);

  useEffect(() => {
    if (phase !== "opening" && phase !== "retrying") return;
    let live = true;
    (async () => {
      const [kept, refresh, schoolJson] = await readAtStartup(Promise.all([load(KEYS.access), load(KEYS.refresh), load(KEYS.school)]));
      if (!live) return;
      // A demo session that ran out while the app was closed is over, and
      // has nothing to renew it: the app opens signed out.
      const demoKept = !!kept && isDemoToken(kept);
      const access = demoKept && secondsLeft(kept) <= 0 ? "" : kept;
      if (kept && !access) remove(KEYS.access).catch(() => {});
      let s: School | null = null;
      if (VARIANT === "school" && schoolJson) {
        try { s = JSON.parse(schoolJson) as School; } catch { s = null; }
      }
      const o = originFor(s);
      setSchool(s);
      // Tokens without a school (School app) mean nothing: not signed in.
      const has = !!(access || refresh) && !!o;
      configure({ origin: o, tokens: { access: access || "", refresh: refresh || "" }, save: keep, signedOut: () => { forget(o); } });
      setSigned(has);
      setDemo(has && demoKept);
      setPhase("ready");
      // Signed in from before: the phone registers for notices again (its
      // token may have changed), without asking for leave a second time.
      // Never for a demo session: its account is every visitor's.
      if (has && !demoKept) registerPushDevice(false).catch(() => {});
    })().catch(() => {
      if (live) setPhase("failed");
    });
    return () => { live = false; };
  }, [forget, keep, setSchool, phase]);

  const chooseSchool = useCallback(async (s: School | null) => {
    if (VARIANT !== "school") return;
    if (s) await save(KEYS.school, JSON.stringify(s));
    else await remove(KEYS.school);
    setSchool(s);
    configure({ origin: originFor(s), tokens: { access: "", refresh: "" }, save: keep, signedOut: () => {} });
  }, [keep, setSchool]);

  const setSignedIn = useCallback(async (t: Tokens) => {
    const origin = originFor(schoolNow.current);
    await Promise.all([save(KEYS.access, t.access), t.refresh ? save(KEYS.refresh, t.refresh) : remove(KEYS.refresh)]);
    configure({ origin, tokens: t, save: keep, signedOut: () => { forget(origin); } });
    const isDemo = isDemoToken(t.access);
    setDemo(isDemo);
    setSigned(true);
    // Notices to this phone (docs/push.md); a phone that says no, or the
    // web build, simply gets none. A demo session is not asked at all: the
    // made-up person's notices are not the visitor's.
    if (!isDemo) registerPushDevice().catch(() => {});
  }, [forget, keep]);

  const signOut = useCallback(async () => {
    // Exit demo: nothing was registered and the server holds no sign-in
    // for a demo session, so there is nothing to tell it.
    if (!demo) {
      await forgetPushDevice().catch(() => {});
      try {
        await api.post("/api/v1/auth/logout", { refresh_token: currentRefreshToken() || undefined });
      } catch {
        // Offline: forgotten here all the same; the family ends when the
        // server next hears of it, or by "Sign out everywhere" on the website.
      }
    }
    await forget(origin);
  }, [demo, forget, origin]);

  const value = useMemo(() => ({ ready, restoreProblem, signedIn, demo, origin, school, chooseSchool, setSignedIn, signOut }),
    [ready, restoreProblem, signedIn, demo, origin, school, chooseSchool, setSignedIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside SessionProvider");
  return s;
}
