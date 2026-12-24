// Three screens after the second review (2026-11-12), each against a
// stand-in API:
// - scanning a computer's code in the app's camera signs it in at once
//   (2026-11-15, /scan), and a refused code is not asked about again;
// - the Fees screen keeps the API's own words on screen when it will not
//   take another proof (409, ten waiting) or print again yet (429).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";

import ApproveSignIn from "@/app/(app)/approve-signin";
import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { Invoice } from "@/features/school/Fees";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({}) }));
// The camera as a plain view; a press on it is a code read.
jest.mock("expo-camera", () => {
  const { Pressable } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
    CameraView: (p: { onBarcodeScanned?: (r: { data: string }) => void }) => (
      <>
        <Pressable testID="camera" onPress={() => p.onBarcodeScanned?.({ data: "https://app.danitex.org/qr/abcdefghijklmnop1234" })} />
        {/* Two readings before React re-renders, as a real camera does. */}
        <Pressable testID="camera-twice" onPress={() => { p.onBarcodeScanned?.({ data: "https://app.danitex.org/qr/abcdefghijklmnop1234" }); p.onBarcodeScanned?.({ data: "https://app.danitex.org/qr/abcdefghijklmnop1234" }); }} />
      </>
    ),
  };
});
jest.mock("@/features/school/files", () => ({
  pickFile: jest.fn(async () => ({ uri: "file:///slip.pdf", name: "slip.pdf", type: "application/pdf", size: 1000 })),

}));
// The phone's download says only that it failed; the screen then asks the
// API why (features/school/pdf.ts).
jest.mock("expo-file-system", () => ({
  Paths: { cache: "cache" },
  Directory: class { exists = true; create() {} },
  File: class { static downloadFileAsync(): Promise<never> { return Promise.reject(new Error("download failed")); } },
}));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => {}) }));

const slow = { timeout: 8000 };
type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const invoice = {
  school: "Kings College", proofs: [], payments: [],
  invoice: { id: 3, number: "INV-000003", title: "First term fees", status: "unpaid", billed_name: "Ada Obi", class: "JSS1 A", term: "First Term", due_on: null,
    lines: [{ label: "Tuition", amount_kobo: 5_000_000 }], total_kobo: 5_000_000, paid_kobo: 0, balance_kobo: 5_000_000, instructions: "", cancel_reason: "" },
};
const tenWaiting = "10 proofs of payment are waiting on this invoice already. The bursary will go through them; send another once it has.";
const tooManyPrints = "Too many prints from here. Wait a minute, then try again.";

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const within = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  clients.push(client);
  return <QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider>;
};

beforeEach(() => {
  sent = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url), method = init?.method ?? "GET";
    sent.push({ url: u, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    if (u.endsWith("/auth/signin/qr/scan")) return reply({ status: "approved", place: "danitex" });
    if (u.endsWith("/proofs") || u.includes("/proofs?")) return reply({ status: 409, title: "Conflict", detail: tenWaiting }, 409);
    if (u.endsWith("/fees/pay/KEY/pdf")) return reply({ status: 429, title: "Too Many Requests", detail: tooManyPrints }, 429);
    if (u.endsWith("/fees/pay/KEY")) return reply(invoice);
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

test("scanning a computer's code signs it in at once, with nothing to confirm", async () => {
  await render(within(<ApproveSignIn />));
  await fireEvent.press(await screen.findByTestId("camera"));
  expect(await screen.findByText("The computer is signed in", {}, slow)).toBeTruthy();
  expect(screen.queryByText(/Approve|Not me|number/)).toBeNull();
  expect(sent).toEqual([{ url: "https://app.danitex.org/api/v1/auth/signin/qr/scan", method: "POST", body: { qr: "abcdefghijklmnop1234" } }]);
});

test("a code read twice at once is sent once, and the signed-in screen shows no error", async () => {
  let n = 0;
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), method: init?.method ?? "GET", body: undefined });
    n += 1;
    return n === 1 ? reply({ status: "approved", place: "danitex" })
      : reply({ status: 409, title: "Conflict", detail: "This code has been answered already. Show a new code on the computer to sign in again." }, 409);
  });
  await render(within(<ApproveSignIn />));
  await fireEvent.press(await screen.findByTestId("camera-twice"));
  expect(await screen.findByText("The computer is signed in", {}, slow)).toBeTruthy();
  await new Promise((r) => setTimeout(r, 50));
  expect(sent.filter((x) => x.url.endsWith("/qr/scan"))).toHaveLength(1);
  expect(screen.queryByText(/answered already/)).toBeNull();
});

test("a code the API refused is not asked about again while the camera still sees it", async () => {
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), method: init?.method ?? "GET", body: undefined });
    return reply({ status: 409, title: "Conflict", detail: "That code has expired. Show a new one on the computer." }, 409);
  });
  await render(within(<ApproveSignIn />));
  await fireEvent.press(await screen.findByTestId("camera"));
  expect(await screen.findByText("That code has expired. Show a new one on the computer.", {}, slow)).toBeTruthy();
  // The camera goes on reading the same code.
  await fireEvent.press(screen.getByTestId("camera"));
  await fireEvent.press(screen.getByTestId("camera"));
  await new Promise((r) => setTimeout(r, 50));
  expect(sent.filter((x) => x.url.endsWith("/qr/scan"))).toHaveLength(1);
});

test("a proof refused because ten are waiting says so, in the API's words, and keeps the form", async () => {
  await render(within(<Invoice payKey="KEY" />));
  await fireEvent.press(await screen.findByTestId("send-proof", {}, slow));
  await fireEvent.changeText(screen.getByTestId("proof-amount"), "20000");
  await fireEvent.press(screen.getByText("PDF"));
  expect(await screen.findByText("slip.pdf")).toBeTruthy();
  await fireEvent.press(screen.getByText("Send"));
  expect(await screen.findByTestId("proof-refused", {}, slow)).toHaveTextContent(tenWaiting);
  // Still there to send again once the bursary has gone through them.
  expect(screen.getByText("slip.pdf")).toBeTruthy();
});

test("a print refused for being one too many says to wait, in the API's words", async () => {
  await render(within(<Invoice payKey="KEY" />));
  await fireEvent.press(await screen.findByText("The invoice (PDF)", {}, slow));
  expect(await screen.findByTestId("print-refused", {}, slow)).toHaveTextContent(tooManyPrints);
});
