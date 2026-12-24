// The phone-app walkthrough of 2026-11-16: a driver's and a bursar's Home
// (tiles of their own, never "no role"), the register tile only for a
// teacher with a form class, the gate's choice by role, caption languages
// by name, and a lesson picture's description kept for screen readers.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { gateWays, tabsFor, tilesFor, websiteSub } from "@/features/school/dashboard";
import { SchoolHome } from "@/features/school/Home";
import { captionsLine } from "@/features/learn/captions";
import { segments } from "@/features/learn/reading";
import { ZoomView } from "@/features/learn/ZoomView";
import { rolesFrom } from "@/lib/roles";

jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), VARIANT: "school" }));
// useFocusEffect as a plain effect: the screen is in front while mounted.
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual<typeof import("react")>("react").useEffect(cb, [cb]) }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({ school: { name: "Kings College", address: "kings.danitex.org", motto: "" }, demo: false, signOut: jest.fn(), chooseSchool: jest.fn() }),
}));

const keys = (roles: string[], facts = {}) => tilesFor(rolesFrom(roles), facts).map((t) => t.key);

describe("tiles for every role", () => {
  test("a driver has the bus and the notices", () => {
    const t = tilesFor(rolesFrom(["driver"]));
    expect(t.map((x) => x.key)).toEqual(["gate", "notices"]);
    expect(t[0]).toMatchObject({ title: "The bus", href: "/school/gate" });
    expect(websiteSub(rolesFrom(["driver"]))).toBe("The gate and the bus");
  });

  test("a bursar has the fees, on the school's website, and the notices", () => {
    const t = tilesFor(rolesFrom(["bursar"]));
    expect(t.map((x) => x.key)).toEqual(["fees-office", "notices"]);
    expect(t[0]).toMatchObject({ href: "/staff/fees", web: true });
    // An admin who is also the bursar is the office already: no website tile.
    expect(keys(["admin", "bursar"])).not.toContain("fees-office");
  });

  test("a bursar-only account's tabs are Home, Notices and More: no Scores, which is the office's marks", () => {
    expect(tabsFor(rolesFrom(["bursar"])).map((t) => t.name)).toEqual(["index", "notices", "more"]);
  });

  test("a teacher's register tile is offered only with a form class to take", () => {
    const arm = (id: number) => ({ id, name: "A", level_name: "JSS1" });
    expect(keys(["teacher"], { formArms: [] })).not.toContain("register");
    expect(keys(["teacher"], { formArms: [arm(1), arm(2)] })).toContain("register");
    // Not yet known: offered, as before, rather than flickering in.
    expect(keys(["teacher"])).toContain("register");
    // The office's attendance is every class's, form class or none.
    expect(keys(["admin"], { formArms: [] })).toContain("register");
  });

  // Cloud test 2026-11-20: the tile opened the top of Scores, with the
  // register under fifteen subject rows.
  test("a teacher's register tile opens their one form class's register; with several, the form classes on Scores", () => {
    const tile = (facts: object) => tilesFor(rolesFrom(["teacher"]), facts).find((t) => t.key === "register")!;
    expect(tile({ formArms: [{ id: 4, name: "A", level_name: "JSS 2" }], sessionId: 9 }).href)
      .toBe("/school/register/4?session=9&name=JSS%202%20A");
    expect(tile({ formArms: [{ id: 4, name: "A", level_name: "JSS2" }, { id: 5, name: "B", level_name: "JSS2" }], sessionId: 9 }).href).toBe("/scores?show=forms");
    expect(tile({}).href).toBe("/scores?show=forms");
  });

  test("the gate offers each person only the ways the API lets them record", () => {
    expect(gateWays(rolesFrom(["driver"]))).toEqual(["bus"]);
    expect(gateWays(rolesFrom(["gateman"]))).toEqual(["gate"]);
    expect(gateWays(rolesFrom(["gateman", "driver"]))).toEqual(["gate", "bus"]);
    expect(gateWays(rolesFrom(["admin"]))).toEqual(["gate", "bus"]);
  });
});

describe("Home", () => {
  const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
  let roles: string[];
  beforeEach(() => {
    configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
    globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {}, boarding: false });
      if (u.endsWith("/school/my-roles")) return reply({ roles, platform_admin: false, view: "", views: [] });
      if (u.endsWith("/auth/me")) return reply({ name: "Mr Musa Bello" });
      if (u.endsWith("/school/announcements")) return reply({ announcements: [] });
      if (u.endsWith("/schools/sessions")) return reply([{ id: 1, name: "2026/2027", starts_on: "2026-09-01", ends_on: "2027-07-31", is_current: true }]);
      if (u.includes("/schools/sessions/1/terms")) return reply([{ id: 3, session_id: 1, number: 1, name: "First Term", starts_on: "2026-09-01", ends_on: "2026-12-18", is_current: true }]);
      if (u.includes("/schools/my-classes")) return reply({ subjects: [], form_arms: [], sheets: [] });
      throw new Error(`unexpected ${u}`);
    }) as typeof fetch;
  });
  const show = () => render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastHost><SchoolHome /></ToastHost></QueryClientProvider>
    </SafeAreaProvider>,
  );

  test("a driver gets their tiles and is never told they have no role", async () => {
    roles = ["driver"];
    await show();
    expect(await screen.findByTestId("tile-gate", {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByTestId("tile-notices")).toBeTruthy();
    expect(screen.queryByText(/not given you a role/)).toBeNull();
  });

  test("a teacher with no form class has no register tile", async () => {
    roles = ["teacher"];
    await show();
    expect(await screen.findByTestId("tile-scores", {}, { timeout: 8000 })).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("tile-register")).toBeNull());
  });

  test("only somebody with no role here is told so", async () => {
    roles = [];
    await show();
    expect(await screen.findByText(/not given you a role/, {}, { timeout: 8000 })).toBeTruthy();
  });
});

test("caption languages are named, never coded", () => {
  expect(captionsLine(["en"])).toBe("Captions: English");
  expect(captionsLine(["en", "yo"])).toBe("Captions: English, Yoruba");
  expect(captionsLine([])).toBe("");
});

describe("a lesson picture", () => {
  test("keeps its description apart from a short caption the lesson gives", () => {
    const [a, b] = segments('![A long description of the apparatus, for a screen reader](lessons/a.png)\n\n![The apparatus](lessons/b.png "Figure 1")');
    expect(a).toEqual({ t: "picture", alt: "A long description of the apparatus, for a screen reader", key: "lessons/a.png" });
    expect(b).toEqual({ t: "picture", alt: "The apparatus", key: "lessons/b.png", caption: "Figure 1" });
  });

  test("full screen shows no caption from the description, which stays the screen reader's", async () => {
    const alt = "A table of the seven SI base quantities with their units and symbols";
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <ZoomView zoom={{ uri: "https://example.test/si.png", alt }} onClose={() => {}} />
      </SafeAreaProvider>,
    );
    expect(screen.queryByText(alt)).toBeNull();
    expect(screen.getByLabelText(alt)).toBeTruthy();
  });
});
