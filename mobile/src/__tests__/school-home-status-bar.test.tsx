// School's Home scrolls its hero away under a strip in the hero's colour
// as tall as the phone's status bar, drawn above the page: without it the
// school's name and the greeting ran under the clock and the battery once
// a longer Home (a parent's) was scrolled (walkthrough 2026-11-28). And
// while Home is in front it claims light words for the bar, which in light
// mode were dark on the dark green hero.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { SchoolHome } from "@/features/school/Home";
import { BrandProvider } from "@/lib/brand";
import { barStyle, useLightBarClaimed } from "@/lib/statusBar";
import { brandFrom, SchemeProvider } from "@/lib/theme";

jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), VARIANT: "school" }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => () => {}) } }));
// useFocusEffect as a plain effect: the screen is in front while mounted.
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual<typeof import("react")>("react").useEffect(cb, [cb]) }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({ school: { name: "Kings College", address: "kings.danitex.org", motto: "" }, demo: false, signOut: jest.fn(), chooseSchool: jest.fn() }),
}));

const reply = (body: unknown) =>
  ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

beforeEach(() => {
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {}, boarding: false });
    if (u.endsWith("/school/my-roles")) return reply({ roles: ["parent"], platform_admin: false, view: "", views: ["parent"] });
    if (u.endsWith("/auth/me")) return reply({ id: 41, name: "Mr Chukwuemeka Nwosu" });
    if (u.endsWith("/school/announcements")) return reply({ announcements: [] });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

let client: QueryClient | null = null;
afterEach(() => { client?.clear(); client = null; });

test.each(["light", "dark"] as const)("the status bar's strip is the hero's colour and the status bar's height (%s)", async (scheme) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SchemeProvider scheme={scheme}><BrandProvider colour={null}><QueryClientProvider client={client}><ToastHost>
        <SchoolHome />
      </ToastHost></QueryClientProvider></BrandProvider></SchemeProvider>
    </SafeAreaProvider>,
  );
  await screen.findAllByTestId(/^tile-/, {}, { timeout: 8000 });
  expect(screen.getByTestId("home-status-bar")).toHaveStyle({ position: "absolute", top: 0, height: 47, backgroundColor: brandFrom(null, scheme).deep });
}, 15000);

// What the root layout reads (app/_layout.tsx), seen from a component.
function Claim({ onClaim }: { onClaim: (c: boolean) => void }) {
  onClaim(useLightBarClaimed());
  return null;
}

test("Home claims light status-bar words while it is in front, and lets go when it leaves", async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let claimed = false;
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const home = (on: boolean) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <SchemeProvider scheme="light"><BrandProvider colour={null}><QueryClientProvider client={client!}><ToastHost>
        <Claim onClaim={(c) => { claimed = c; }} />
        {on ? <SchoolHome /> : null}
      </ToastHost></QueryClientProvider></BrandProvider></SchemeProvider>
    </SafeAreaProvider>
  );
  const r = await render(home(true));
  await screen.findAllByTestId(/^tile-/, {}, { timeout: 8000 });
  expect(claimed).toBe(true);
  expect(barStyle("light", claimed)).toBe("light");
  await r.rerender(home(false));
  expect(claimed).toBe(false);
  expect(barStyle("light", claimed)).toBe("dark");
  expect(barStyle("dark", false)).toBe("light");
}, 15000);
