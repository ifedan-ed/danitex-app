// "Try the demo" in danitex School (docs/demo.md): when the school chosen
// is danitex's demo school, the sign-in screen offers its made-up people
// instead of a sign-in, as the website's sign-in page does there. Apple's
// and Google's reviewers look around the app this way, with no account.
//
// The API says which school is the demo by answering GET /auth/demo on its
// address (404 on every other), so the one request both asks "is this the
// demo?" and brings the personas. Signing in sends "app": true, as the
// app's own sign-in does, and is answered with an app's access token for a
// demo session: no refresh token, it lasts session_minutes and is not
// renewed (lib/session.tsx holds it; api/client.ts signs out when it ends).
import type { components } from "@/api/schema";
import type { Tokens } from "@/api/client";
import { signinPost, SignInError } from "./signin";
import { refusal } from "@/api/client";
import type { IconName } from "@/components/Icon";

export type Demo = components["schemas"]["DemoOutBody"];
export type DemoPersona = components["schemas"]["DemoPersonaOut"];

/** The demo's personas on this address, or null when it is not the demo
 * school. Anything but those two answers is thrown (unreachable). */
export async function demoAt(origin: string): Promise<Demo | null> {
  let res: Response;
  try {
    res = await fetch(`${origin}/api/v1/auth/demo`, { headers: { Accept: "application/json" } });
  } catch {
    throw new SignInError(0, "danitex could not be reached. Check your connection.", "offline");
  }
  if (res.status === 404) return null;
  if (!res.ok) {
    const r = refusal(await res.json().catch(() => null), res.status);
    throw new SignInError(res.status, r.message, r.reason);
  }
  return (await res.json()) as Demo;
}

/** Signs in as one of the demo's people: an access token alone. */
export async function demoSignIn(origin: string, persona: DemoPersona["persona"]): Promise<Tokens> {
  const t = await signinPost<{ access_token: string }>(origin, "/auth/demo", { persona, app: true });
  return { access: t.access_token, refresh: "" };
}

export const personaIcon: Record<DemoPersona["persona"], IconName> = {
  admin: "school", form_teacher: "clipboard", subject_teacher: "book", student: "pencil", parent: "users",
};
