// The school's own library in the School app (docs/school-library.md): the
// desk scans a book, lends it and takes it back; a student or parent sees
// what they have; and only the librarian and the office are offered the desk.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { tabsFor, tilesFor, websiteSub } from "@/features/school/dashboard";
import { LibraryDesk } from "@/features/school/LibraryDesk";
import { MyLibraryBooks } from "@/features/school/MyLibraryBooks";
import { fineText, inDays, loanBadge } from "@/features/school/schoolBooks";
import { appRouteForLink } from "@/lib/links";
import { rolesFrom, schoolRolesFrom, viewsFor } from "@/lib/roles";

jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), VARIANT: "school" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("expo-camera", () => {
  const { Pressable } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
    // Two readings before React re-renders, as a real camera does.
    CameraView: (p: { onBarcodeScanned?: (r: { data: string }) => void }) => (
      <Pressable testID="camera" onPress={() => { p.onBarcodeScanned?.({ data: "KC-7" }); p.onBarcodeScanned?.({ data: "KC-7" }); }} />
    ),
  };
});

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
let sent: { url: string; method: string; body: unknown }[];
let roles: string[];
let out: boolean;
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const loan = {
  id: 5, book_id: 1, title: "Things Fall Apart", author: "Chinua Achebe", copy_id: 21, code: "KC-7", student_id: 11, user_id: null, borrower: "Okafor Ada",
  admission_no: "KC/001", class: "JSS1 A", yours: false, lent_on: "2026-11-02", due_on: "2026-11-16", renewals: 0, ended_on: "", status: "out", days_late: 3,
  fine_kobo: 15000, fine_status: "running", fine_settled_on: "",
};

beforeEach(() => {
  sent = [];
  roles = ["librarian"];
  out = false;
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/school/my-roles")) return reply({ roles, platform_admin: false, view: "", views: [], school_books: true });
    if (u.endsWith("/school/book-settings")) return reply({ loan_days: 14, max_loans: 0, fine_kobo_per_day: 5000 });
    if (u.includes("/book-desk/find")) {
      return reply({ book: { id: 1, title: "Things Fall Apart", author: "Chinua Achebe", isbn: "", shelf: "A2", copies: 1, lent: out ? 1 : 0 },
        copies: [{ id: 21, code: "KC-7", status: "in_use", ...(out ? { loan } : {}) }], copy_id: 21 });
    }
    if (u.includes("/book-desk/borrowers")) {
      return reply([[11, "Okafor Ada", "KC/001"], [12, "Eze Chidi", "KC/002"]].map(([student_id, name, admission_no]) => ({ student_id, user_id: null, name, admission_no, class: "JSS1 A", active: true })));
    }
    if (u.endsWith("/book-desk/scan-in")) {
      const { isbn, title } = JSON.parse(String(init?.body)) as { isbn: string; title?: string };
      if (isbn !== "9780435905255" && !title) return reply({ result: "unknown", isbn, added: [] });
      return reply({ result: "new", isbn, added: ["1"], detail: { book: { id: title ? 2 : 1, title: title ?? "Things Fall Apart", author: title ? "" : "Chinua Achebe", isbn, shelf: "", copies: 1, lent: 0 }, copies: [{ id: title ? 90 : 31, code: "1", status: "in_use" }] } });
    }
    if (method === "POST" && u.endsWith("/school/books/1/copies")) {
      return reply({ book: { id: 1, title: "Things Fall Apart", author: "Chinua Achebe", isbn: "9780435905255", shelf: "", copies: 40, lent: 0 },
        copies: Array.from({ length: 40 }, (_, i) => ({ id: 31 + i, code: String(i + 1), status: "in_use" })) }, 201);
    }
    if (method === "DELETE") return reply(null, 204);
    if (method === "POST" && u.endsWith("/school/book-loans")) return reply({ ...loan, days_late: 0 }, 201);
    if (method === "POST" && u.endsWith("/book-loans/5/return")) return reply({ ...loan, status: "returned", fine_status: "owed" });
    if (u.includes("/book-loans/mine")) return reply({ loans: [loan], total: 30, page_size: 25, fines_owed_kobo: 5000 });
    if (u.includes("/school/book-loans")) return reply({ loans: [loan], total: 1, page_size: 25 });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

function wrap(ui: React.ReactElement) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastHost>{ui}</ToastHost></QueryClientProvider>;
}

const enter = async (code: string) => {
  await fireEvent.changeText(await screen.findByTestId("desk-code", {}, slow), code);
  await fireEvent.press(screen.getByTestId("desk-find"));
};
const posts = () => sent.filter((s) => s.method === "POST");

test("the person once, then every scan lends them a book", async () => {
  await render(wrap(<LibraryDesk />));
  await fireEvent.changeText(await screen.findByTestId("borrower-search", {}, slow), "oka");
  await fireEvent.press(await screen.findByTestId("borrower-s11", {}, slow));
  await fireEvent.press(await screen.findByTestId("desk-scan", {}, slow));
  await fireEvent.press(await screen.findByTestId("camera", {}, slow));
  expect(await screen.findByTestId("desk-undo-5", {}, slow)).toBeTruthy();
  // One barcode, read twice by the camera, is one book; the camera stays open.
  expect(posts().map((s) => s.body)).toEqual([{ student_id: 11, copy_id: 21 }]);
  expect(screen.getByTestId("camera")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("desk-undo-5"));
  await waitFor(() => expect(screen.queryByTestId("desk-undo-5")).toBeNull(), slow);
});

test("a card and the next person's card", async () => {
  await render(wrap(<LibraryDesk />));
  await enter("kc/001");
  expect(await screen.findByText("Okafor Ada", {}, slow)).toBeTruthy();
  await enter("KC/002");
  expect(await screen.findByText("Eze Chidi", {}, slow)).toBeTruthy();
  await enter("KC-7");
  await waitFor(() => expect(posts().at(-1)?.body).toEqual({ student_id: 12, copy_id: 21 }), slow);
});

test("every book scanned is taken back, with its fine", async () => {
  out = true;
  await render(wrap(<LibraryDesk />));
  await fireEvent.press(await screen.findByText("Take back", {}, slow));
  await enter("KC-7");
  expect(await screen.findByText("Fine ₦150 to pay", {}, slow)).toBeTruthy();
  expect(posts()[0]?.url).toMatch(/book-loans\/5\/return$/);
  out = false;
  await enter("KC-7");
  expect(await screen.findByText("Things Fall Apart is not lent out.", {}, slow)).toBeTruthy();
});

test("books are scanned in, counted, and named when nobody knows them", async () => {
  await render(wrap(<LibraryDesk />));
  await fireEvent.press(await screen.findByText("Add", {}, slow));
  await enter("9780435905255");
  expect(await screen.findByText("Chinua Achebe · 1 added now · 1 in the library", {}, slow)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("more-9780435905255"), "39");
  await fireEvent.press(screen.getByTestId("more-add-9780435905255"));
  expect(await screen.findByText("40 copies added now", {}, slow)).toBeTruthy();
  await enter("9789780237776");
  await enter("9789780237776");
  expect(await screen.findByText("9789780237776 · 2 scanned", {}, slow)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("title-9789780237776"), "New Maths");
  await fireEvent.press(screen.getByTestId("add-9789780237776"));
  await waitFor(() => expect(posts().at(-1)?.body).toMatchObject({ isbn: "9789780237776", title: "New Maths", number: 2 }), slow);
  await fireEvent.press(await screen.findByTestId("undo-9780435905255", {}, slow));
  await waitFor(() => expect(screen.queryByTestId("undo-9780435905255")).toBeNull(), slow);
  expect(sent.some((s) => s.method === "DELETE" && s.url.endsWith("/school/books/1"))).toBe(true);
});

test("the desk is closed to a teacher", async () => {
  roles = ["teacher"];
  await render(wrap(<LibraryDesk />));
  expect(await screen.findByText("The librarian only", {}, slow)).toBeTruthy();
});

test("a parent sees their child's books, by the page", async () => {
  roles = ["parent"];
  await render(wrap(<MyLibraryBooks />));
  expect(await screen.findByText("Things Fall Apart", {}, slow)).toBeTruthy();
  expect(screen.getByText("Okafor Ada")).toBeTruthy();
  expect(screen.getByText("Fine ₦150 so far")).toBeTruthy();
  expect(screen.getByText("₦50 in fines to pay at the school library.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("page-next"));
  await waitFor(() => expect(sent.some((s) => s.url.endsWith("/book-loans/mine?page=2"))).toBe(true), slow);
});

test("who is offered the desk and their books", () => {
  const keys = (list: string[], schoolBooks = true) => tilesFor(rolesFrom(list), { schoolBooks }).map((t) => t.key);
  expect(viewsFor(["librarian"])).toEqual(["staff"]);
  expect(keys(["librarian"])).toEqual(["school-library", "my-library-books", "notices"]);
  expect(keys(["admin"])).toContain("school-library");
  expect(keys(["teacher"])).not.toContain("school-library");
  expect(keys(["student"])).toContain("my-library-books");
  expect(keys(["student"], false)).not.toContain("my-library-books");
  expect(tabsFor(rolesFrom(["librarian"])).map((t) => t.name)).toEqual(["index", "notices", "more"]);
  expect(websiteSub(rolesFrom(["librarian"]))).toMatch(/library/);
  expect(schoolRolesFrom({ roles: ["librarian"], school_books: true }, true)).toMatchObject({ librarian: true, schoolBooks: true });
  const to = (path: string) => appRouteForLink(path, "https://kings.danitex.org", "school");
  expect(to("/my-library-books")).toEqual({ kind: "app", route: "/school/my-library-books" });
  expect(to("/staff/school-library")).toEqual({ kind: "app", route: "/school/library-desk" });
});

test("the library's words", () => {
  expect(inDays("2026-12-25", 14)).toBe("2027-01-08");
  expect(loanBadge({ status: "out", days_late: 1 })).toEqual(["1 day late", "danger"]);
  expect(loanBadge({ status: "returned", days_late: 4 })).toEqual(["Returned", "neutral"]);
  expect(fineText({ fine_kobo: 0, fine_status: "" })).toBe("");
  expect(fineText({ fine_kobo: 5000, fine_status: "waived" })).toBe("Fine ₦50 waived");
});
