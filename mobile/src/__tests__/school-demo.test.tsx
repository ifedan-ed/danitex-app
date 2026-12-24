// "Try the demo" in danitex School (docs/demo.md; the owner, 2026-11-12): on
// the demo school the sign-in screen offers its made-up people; a demo
// session is an access token alone, marked demo, that registers no phone
// for notices, exits without asking the server anything, and ends itself
// when the token runs out.
import { useEffect } from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { api, isDemoToken } from "@/api/client";
import { DemoBanner, DemoSignIn } from "@/features/school/DemoSignIn";
import { demoAt, type Demo } from "@/lib/demo";
import { SessionProvider, useSession } from "@/lib/session";
import { load, save } from "@/lib/storage";

const mockRegister = jest.fn(async () => {});
const mockForget = jest.fn(async () => {});
jest.mock("@/lib/push", () => ({
  registerPushDevice: (...a: unknown[]) => mockRegister(...(a as [])),
  forgetPushDevice: () => mockForget(),
  dropKeptPushToken: jest.fn(async () => {}),
}));
jest.mock("@/lib/config", () => ({
  ...jest.requireActual("@/lib/config"), VARIANT: "school", originOf: (host: string) => `https://${host}`,
}));

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "");
const token = (claims: object, secondsLeft = 3600) => `${b64({ alg: "none" })}.${b64({ exp: Math.floor(Date.now() / 1000) + secondsLeft, ...claims })}.sig`;

const demo: Demo = {
  session_minutes: 60, resets_at: "2026-11-13T02:00:00Z",
  personas: [
    { persona: "admin", label: "School admin", name: "Mrs. Folake Adebayo", detail: "Principal" },
    { persona: "form_teacher", label: "Form teacher", name: "Mr. Ifeanyi Obi", detail: "Form teacher of JSS3 A" },
    { persona: "subject_teacher", label: "Subject teacher", name: "Mr. Emeka Nwankwo", detail: "Teaches Mathematics" },
    { persona: "student", label: "Student", name: "Chidinma Nwosu", detail: "A JSS3 A pupil" },
    { persona: "parent", label: "Parent", name: "Mr. Chukwuemeka Nwosu", detail: "Parent of two pupils" },
  ],
};
const school = { slug: "demo", name: "Demo Secondary School", address: "demo.danitex.org", motto: "", primary_colour: "" };

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let answer: (s: Sent) => { status: number; body?: unknown };
const reply = (status: number, body?: unknown) => ({ status, ok: status < 300, json: async () => body, text: async () => (body === undefined ? "" : JSON.stringify(body)) }) as Response;

beforeEach(async () => {
  sent = [];
  mockRegister.mockClear(); mockForget.mockClear();
  answer = () => ({ status: 404, body: { detail: "nothing here" } });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const s = { url: String(url), method: init?.method ?? "GET", body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
    sent.push(s);
    const a = answer(s);
    return reply(a.status, a.body);
  }) as typeof fetch;
  await save("school", JSON.stringify(school));
  await save("access", "");
  await save("refresh", "");
});

// What the session says, shown as text, with the session itself kept for
// the test to call. It is handed out after each commit (an effect), not
// written to the test's variable while the probe draws.
let session: ReturnType<typeof useSession>;
function Probe() {
  const now = useSession();
  useEffect(() => { session = now; });
  return <Text testID="probe">{`${now.ready ? "ready" : "starting"} ${now.signedIn ? "in" : "out"} ${now.demo ? "demo" : "person"}`}</Text>;
}
const mount = async (children = <Probe />) => {
  await render(<SessionProvider>{children}</SessionProvider>);
  await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent(/^ready/));
};

test("only the demo school's address has the demo", async () => {
  answer = () => ({ status: 200, body: demo });
  expect((await demoAt("https://demo.danitex.org"))?.personas).toHaveLength(5);
  expect(sent[0].url).toBe("https://demo.danitex.org/api/v1/auth/demo");
  answer = () => ({ status: 404, body: { detail: "There is no demo on this address" } });
  expect(await demoAt("https://kings.danitex.org")).toBeNull();
});

test("lists who to look around as and signs in as one, as the app", async () => {
  const access = token({ demo: true });
  answer = (s) => (s.method === "POST" ? { status: 200, body: { access_token: access, token_type: "bearer", expires_in: 3600 } } : { status: 404 });
  await mount(<><Probe /><DemoSignIn demo={demo} /></>);
  for (const label of ["School admin", "Form teacher", "Subject teacher", "Student", "Parent"]) expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByText(/A visit lasts 60 minutes, and every change is reset each night/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("demo-subject_teacher"));
  await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("ready in demo"));
  expect(sent.filter((s) => s.method === "POST")).toEqual([
    { url: "https://demo.danitex.org/api/v1/auth/demo", method: "POST", body: { persona: "subject_teacher", app: true } },
  ]);
  // Kept as the sign-in is, with no refresh token; no phone registered.
  expect(await load("access")).toBe(access);
  expect(await load("refresh")).toBeFalsy();
  expect(mockRegister).not.toHaveBeenCalled();
});

test("says why a demo sign-in was refused", async () => {
  answer = () => ({ status: 429, body: { detail: "Too many demo sign-ins from here. Try again later." } });
  await mount(<><Probe /><DemoSignIn demo={demo} /></>);
  await fireEvent.press(screen.getByTestId("demo-student"));
  expect(await screen.findByTestId("demo-error")).toHaveTextContent(/Too many demo sign-ins/);
  expect(screen.getByTestId("probe")).toHaveTextContent("ready out person");
});

test("the banner's Exit demo forgets the session and tells the server nothing", async () => {
  await save("access", token({ demo: true }));
  await mount(<><Probe /><DemoBanner topInset={0} /></>);
  expect(screen.getByTestId("probe")).toHaveTextContent("ready in demo");
  expect(mockRegister).not.toHaveBeenCalled();
  expect(screen.getByText("You’re exploring the demo school. Changes are reset every night.")).toBeTruthy();
  sent = [];
  await fireEvent.press(screen.getByTestId("demo-exit"));
  await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("ready out person"));
  expect(sent).toEqual([]);
  expect(mockForget).not.toHaveBeenCalled();
  expect(await load("access")).toBeFalsy();
});

test("a demo session that ran out while the app was closed opens signed out", async () => {
  await save("access", token({ demo: true }, -60));
  await mount();
  expect(screen.getByTestId("probe")).toHaveTextContent("ready out person");
  expect(await load("access")).toBeFalsy();
});

test("a demo session ends itself when the server says the token is over", async () => {
  await save("access", token({ demo: true }));
  await mount();
  answer = () => ({ status: 401, body: { detail: "Could not validate credentials" } });
  await act(async () => { await expect(api.get("/api/v1/auth/me")).rejects.toMatchObject({ status: 401 }); });
  await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("ready out person"));
});

test("a person's own sign-in is not a demo, and registers the phone", async () => {
  const access = token({});
  expect(isDemoToken(access)).toBe(false);
  expect(isDemoToken("not-a-token")).toBe(false);
  await save("access", access);
  await save("refresh", "r1");
  await mount();
  expect(screen.getByTestId("probe")).toHaveTextContent("ready in person");
  expect(mockRegister).toHaveBeenCalledWith(false);
  answer = () => ({ status: 204 });
  await act(async () => { await session.signOut(); });
  expect(mockForget).toHaveBeenCalled();
  expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/api/v1/auth/logout"))).toBe(true);
});
