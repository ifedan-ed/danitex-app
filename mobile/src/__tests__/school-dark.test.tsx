// The School app's screens in dark mode: each draws on the dark palette
// (cards, fields, the sheet behind a dialog), the school's deep header keeps
// its white words, the mark pad's Next key reads on the school's colour, and
// an email stays on white paper, as a letter.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { DemoBanner } from "@/features/school/DemoSignIn";
import { SchoolHome } from "@/features/school/Home";
import { MailBody } from "@/features/school/MailBody";
import { mailPage } from "@/features/school/mail";
import { SheetScreen } from "@/features/school/SheetScreen";
import { StudentSearch } from "@/features/school/StudentSearch";
import { BrandProvider } from "@/lib/brand";
import { brandFrom, palettes, SchemeProvider } from "@/lib/theme";

jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), VARIANT: "school" }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => () => {}) } }));
// useFocusEffect as a plain effect: the screen is in front while mounted.
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual<typeof import("react")>("react").useEffect(cb, [cb]) }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({ school: { name: "Kings College", address: "kings.danitex.org", motto: "" }, demo: false, signOut: jest.fn(), chooseSchool: jest.fn() }),
}));

const dark = palettes.dark;
const reply = (body: unknown, status = 200) =>
  ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const sheet = {
  class_subject: { id: 7, arm_id: 1, session_id: 1, subject_code: "MTH", subject_id: 1, subject_name: "Mathematics", teacher_id: 3 },
  term_id: 2, status: "draft",
  components: [{ name: "CA1", weight: 10 }, { name: "Exam", weight: 70 }],
  rows: [{ student_id: 1, name: "Okafor Adaeze", admission_no: "DSS/1", scores: { CA1: null, Exam: null } }],
};

beforeEach(async () => {
  await AsyncStorage.clear();
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {}, boarding: false });
    if (u.endsWith("/school/my-roles")) return reply({ roles: ["admin", "parent"], platform_admin: false, view: "", views: ["office", "parent"] });
    if (u.endsWith("/auth/me")) return reply({ id: 41, name: "Mrs Ada Obi" });
    if (u.endsWith("/school/announcements")) return reply({ announcements: [] });
    if (u.includes("/sheet") && method === "GET") return reply(sheet);
    if (u.includes("/sheet") && method === "PUT") return reply({ ok: true });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

// One cache per screen, let go after the test so no query timer outlives it.
let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
function inDark(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  clients.push(qc);
  // Inside a SafeAreaProvider, as in the app (Home reads the status bar's height).
  return <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}><SchemeProvider scheme="dark"><BrandProvider colour={null}><QueryClientProvider client={qc}><ToastHost>{ui}</ToastHost></QueryClientProvider></BrandProvider></SchemeProvider></SafeAreaProvider>;
}

test("Home: dark tiles and words; the greeting stays white on the deep header; the view sheet on dark", async () => {
  await render(inDark(<SchoolHome />));
  const [tile] = await screen.findAllByTestId(/^tile-/, {}, { timeout: 8000 });
  expect(tile).toHaveStyle({ backgroundColor: dark.card });
  expect(screen.getByTestId("home-greeting")).toHaveStyle({ color: "#fff" });
  await fireEvent.press(screen.getByTestId("view-switch"));
  expect(screen.getByTestId("view-sheet")).toHaveStyle({ backgroundColor: dark.bg });
  expect(screen.getByTestId("view-sheet-backdrop")).toHaveStyle({ backgroundColor: dark.scrim });
}, 15000);

test("the mark sheet: the box being typed in is a dark field, and Next reads on the school's colour", async () => {
  await render(inDark(<SheetScreen classSubjectId={7} termId={2} />));
  expect(await screen.findByTestId("student-name")).toHaveStyle({ color: dark.text });
  // Before, the chosen box turned white under light words: unreadable in dark.
  expect(screen.getByTestId("box-CA1")).toHaveStyle({ backgroundColor: dark.input });
  expect(screen.getByTestId("key-next")).toHaveStyle({ backgroundColor: brandFrom(null, "dark").primary });
  expect(screen.getByText("Next")).toHaveStyle({ color: brandFrom(null, "dark").onPrimary });
});

test("finding a student: a dark field with readable hint text", async () => {
  await render(inDark(<StudentSearch onPick={() => {}} />));
  const box = screen.getByTestId("student-search");
  expect(box.props.placeholderTextColor).toBe(dark.subtle);
  expect(box).toHaveStyle({ color: dark.text });
});

test("the demo strip is the dark warning colour", async () => {
  await render(inDark(<DemoBanner topInset={0} />));
  expect(screen.getByTestId("demo-banner")).toHaveStyle({ backgroundColor: dark.warnBg });
});

test("an email stays on white paper with dark ink in dark mode", async () => {
  await render(inDark(<MailBody html="<p>Hello</p>" images={false} />));
  expect(screen.getByTestId("web-view")).toHaveStyle({ backgroundColor: dark.paper });
  expect(dark.paper).toBe("#ffffff");
  const page = mailPage("<p>Hello</p>", { origin: "https://kings.danitex.org", images: false });
  expect(page).toContain("background:#fff;color:#16201b");
  expect(dark.paperInk).toBe("#16201b");
});
