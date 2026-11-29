// Dark mode on the account screens, the tab bar, the Learn tab, sign-in and
// the School app's school finder: each takes the dark palette under a dark
// phone, and light keeps exactly the values it had.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import type { ReactElement, ReactNode } from "react";
import { StyleSheet, type TextStyle } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Account from "@/app/(app)/account";
import Password from "@/app/(app)/account/password";
import TabsLayout from "@/app/(app)/(tabs)/_layout";
import Learn from "@/app/(app)/(tabs)/learn";
import FindSchool from "@/app/find-school";
import SignIn from "@/app/signin";
import { BrandProvider } from "@/lib/brand";
import { VARIANT } from "@/lib/config";
import { SessionProvider } from "@/lib/session";
import { brandFrom, palettes, SchemeProvider, type Scheme } from "@/lib/theme";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);

// The tab bar's options as expo-router's Tabs is given them.
let mockTabOptions: Record<string, unknown> | null = null;
jest.mock("expo-router", () => {
  function Tabs({ screenOptions }: { screenOptions: Record<string, unknown> }) { mockTabOptions = screenOptions; return null; }
  Tabs.Screen = function Screen() { return null; };
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => ({}),
    useFocusEffect: () => {},
    Tabs,
  };
});
jest.mock("expo-audio", () => ({ RecordingPresets: {}, requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(), useAudioRecorder: () => ({}) }));
jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}), appRouteFor: () => "/results" }));
jest.mock("@/lib/roles", () => ({
  useSchoolRoles: () => ({ ready: true, office: false, bursar: false, teaches: false, gate: false, houseMaster: false, parent: true, student: false }),
}));

const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const overview = { email: "ada@example.com", email_code: true, email_verified: true, has_mailbox: true, passkeys: [], passkeys_here: true, password: true,
  password_min_length: 6, phone: "", phone_codes: false, recent_sign_in: false, recovery_codes: false, sms_code: false, totp: false, two_step_forced: false };

beforeEach(() => {
  mockTabOptions = null;
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = new URL(String(url));
    const p = u.pathname;
    if (p.endsWith("/auth/me")) return reply({ id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234" });
    if (p.endsWith("/auth/me/signin")) return reply(overview);
    if (p.endsWith("/auth/me/schools")) return reply({ account: { id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234", emails: [] },
      schools: [], children: [], records: [], requests: [], staff_requests: [] });
    if (p === "/api/v1/readings/subjects") return reply({ subjects: [{ id: 3, name: "Physics", slug: "physics", readings: 2, levels: [] }], can_edit: { platform: false, school: false, videos: false } });
    if (p === "/api/v1/videos/search" || p === "/api/v1/library") return reply([]);
    if (p === "/api/v1/directory/schools") return reply([{ name: "Kings College", slug: "kings", address: "kings.danitex.org", motto: "", primary_colour: "#1d4ed8" }]);
    if (p === "/api/v1/school") return reply({ name: "Kings College", branding: {} });
    if (p.endsWith("/auth/demo")) return reply({ status: 404, detail: "Not found" }, 404);
    if (p.endsWith("/auth/signin/config")) return reply({ mode: "own", join: "open", methods: ["password", "email_code"], phone: false, password_min_length: 6 });
    // Anything else on these screens (the teacher offer) is simply absent.
    return reply({ status: 404, detail: "Not found" }, 404);
  }) as typeof fetch;
});

function inScheme(scheme: Scheme, ui: ReactElement, colour?: string): ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const Wrap = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <SchemeProvider scheme={scheme}><BrandProvider colour={colour}>
        <QueryClientProvider client={client}><SessionProvider>{children}</SessionProvider></QueryClientProvider>
      </BrandProvider></SchemeProvider>
    </SafeAreaProvider>
  );
  return <Wrap>{ui}</Wrap>;
}

const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as TextStyle) ?? {};

describe("the account screen", () => {
  test("in dark, the name, the avatar and the name field take the dark palette", async () => {
    await render(inScheme("dark", <Account />));
    const name = await screen.findByText("Ada Obi", {}, slow);
    expect(name).toHaveStyle({ color: palettes.dark.text });
    expect(screen.getByText("A")).toHaveStyle({ color: palettes.dark.primary });
    await fireEvent.press(screen.getByText("Change name"));
    const field = screen.getByLabelText("Your name");
    expect(flat(field)).toMatchObject({ backgroundColor: palettes.dark.input, color: palettes.dark.text, borderColor: palettes.dark.borderStrong });
  });

  test("light keeps the field's near-white ground", async () => {
    await render(inScheme("light", <Account />));
    await screen.findByText("Ada Obi", {}, slow);
    await fireEvent.press(screen.getByText("Change name"));
    expect(flat(screen.getByLabelText("Your name"))).toMatchObject({ backgroundColor: "#fafcfb", color: palettes.light.text });
  });
});

test("the password fields are dark fields in dark", async () => {
  await render(inScheme("dark", <Password />));
  const field = await screen.findByTestId("password-new", {}, slow);
  expect(flat(field)).toMatchObject({ backgroundColor: palettes.dark.input, color: palettes.dark.text });
  expect(screen.getByText("New password")).toHaveStyle({ color: palettes.dark.muted });
});

describe("the tab bar", () => {
  test.each(["light", "dark"] as const)("takes the %s palette and the school's colour for it", async (scheme) => {
    await render(inScheme(scheme, <TabsLayout />, "#1d4ed8"));
    const p = palettes[scheme];
    expect(mockTabOptions).toMatchObject({
      tabBarActiveTintColor: VARIANT === "school" ? brandFrom("#1d4ed8", scheme).primary : expect.any(String),
      tabBarInactiveTintColor: p.subtle,
      tabBarStyle: { backgroundColor: p.card, borderTopColor: p.border },
    });
  });
});

test("the Learn tab's search and subjects read in dark", async () => {
  await render(inScheme("dark", <Learn />));
  expect(await screen.findByText("Physics", {}, slow)).toHaveStyle({ color: palettes.dark.text });
  const search = screen.getByTestId("lessons-search");
  expect(flat(search)).toMatchObject({ color: palettes.dark.text });
  expect(search.props.placeholderTextColor).toBe(palettes.dark.subtle);
});

describe("signing in", () => {
  beforeEach(async () => {
    if (VARIANT === "school") {
      await SecureStore.setItemAsync("school", JSON.stringify({ name: "Kings College", slug: "kings", address: "kings.danitex.org", motto: "", primary_colour: "#1d4ed8" }));
    }
  });

  test("the page's text and choices take the dark palette", async () => {
    await render(inScheme("dark", <SignIn />, VARIANT === "school" ? "#1d4ed8" : undefined));
    await screen.findByTestId("signin-email", {}, slow);
    if (VARIANT === "prep") {
      expect(screen.getByText("A school’s students, parents and staff use danitex School.")).toHaveStyle({ color: palettes.dark.subtle });
    } else {
      expect(screen.getByText("Kings College")).toHaveStyle({ color: palettes.dark.text });
      // The school's mark keeps the colour as the school chose it, so its
      // white "d" still reads.
      expect(String(screen.getByLabelText("danitex").props.xml)).toContain('fill="#1d4ed8"');
    }
  });
});

describe("the school finder", () => {
  test("in dark, the search field and each school's colour read", async () => {
    await render(inScheme("dark", <FindSchool />));
    const item = await screen.findByTestId("school-kings", {}, slow);
    expect(item).toBeTruthy();
    const search = screen.getByTestId("school-search");
    expect(flat(search)).toMatchObject({ color: palettes.dark.text });
    expect(search.props.placeholderTextColor).toBe(palettes.dark.subtle);
    expect(screen.getByText("K")).toHaveStyle({ color: brandFrom("#1d4ed8", "dark").onPrimary });
    expect(screen.getByText("Kings College")).toHaveStyle({ color: palettes.dark.text });
    // danitex's mark takes its own green in dark, not the deep green that
    // would vanish into the page.
    expect(String(screen.getByLabelText("danitex").props.xml)).toContain(`fill="${palettes.light.primary}"`);
  });

  test("light keeps the deep green mark and the dot's colour as before", async () => {
    await render(inScheme("light", <FindSchool />));
    await screen.findByTestId("school-kings", {}, slow);
    expect(screen.getByText("K")).toHaveStyle({ color: brandFrom("#1d4ed8").onPrimary });
    expect(String(screen.getByLabelText("danitex").props.xml)).toContain(`fill="${palettes.light.primaryDeep}"`);
  });
});
