// Help collections on their own page, as on the website
// (web/src/help/CollectionPage.tsx): the Help screen lists the collections
// and opens each; the collection's page lists its articles in its order;
// the website's collection address opens it in the app.
import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import { configure } from "@/api/client";
import Help from "@/app/(app)/help/index";
import Collection from "@/app/(app)/help/collection/[slug]";
import { articleCount, collectionIcon, collectionOf } from "@/features/shared/help";
import { appRouteForLink } from "@/lib/links";

let mockSlug = "fees";
jest.mock("@/lib/session", () => ({ useSession: () => ({ demo: false, signedIn: true }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ slug: mockSlug }),
}));

const library = {
  collections: [
    { slug: "fees", title: "Fees and payments", blurb: "Paying, receipts and proof.", icon: "credit-card", articles: ["pay-fees", "gone", "receipts"] },
    { slug: "start", title: "Getting started", blurb: "First steps.", icon: "rocket", articles: ["first"] },
  ],
  articles: [
    { slug: "receipts", title: "Receipts", summary: "Where receipts are.", collection: "fees", updated: "2026-11-01" },
    { slug: "pay-fees", title: "Paying fees", summary: "Pay online or at the bank.", collection: "fees", updated: "2026-11-01" },
    { slug: "first", title: "Your first day", summary: "Sign in.", collection: "start", updated: "2026-11-01" },
  ],
};

const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
let asked: string[];

beforeEach(() => {
  asked = [];
  mockSlug = "fees";
  (router.push as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    asked.push(u);
    if (u === "/help/library") return reply(library);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (el: ReactElement) => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>
  </SafeAreaProvider>);

test("a collection's articles come in its order; one the library lacks is skipped", () => {
  const got = collectionOf(library, "fees");
  expect(got?.collection.title).toBe("Fees and payments");
  expect(got?.articles.map((a) => a.slug)).toEqual(["pay-fees", "receipts"]);
  expect(collectionOf(library, "nope")).toBeNull();
  expect(collectionOf(undefined, "fees")).toBeNull();
  expect(articleCount(1)).toBe("1 article");
  expect(articleCount(2)).toBe("2 articles");
  // The website's icon names, drawn with the app's; an unknown one is a book.
  expect(collectionIcon("credit-card")).toBe("money");
  expect(collectionIcon("no-such-icon")).toBe("book");
});

test("the website's collection address opens the collection in either app", () => {
  expect(appRouteForLink("https://danitex.org/schools/help/c/fees", "https://app.danitex.org", "prep")).toEqual({ kind: "app", route: "/help/collection/fees" });
  expect(appRouteForLink("/schools/help/c/fees/", "https://kings.danitex.org", "school")).toEqual({ kind: "app", route: "/help/collection/fees" });
  // The help home and an article are unchanged.
  expect(appRouteForLink("/schools/help", "https://app.danitex.org", "prep")).toEqual({ kind: "app", route: "/help" });
  expect(appRouteForLink("/schools/help/pay-fees", "https://app.danitex.org", "prep")).toEqual({ kind: "app", route: "/help/article/pay-fees" });
});

test("Help lists the collections, each opening its own page", async () => {
  await show(<Help />);
  const row = await screen.findByTestId("help-collection-fees", {}, { timeout: 8000 });
  expect(screen.getByText("Paying, receipts and proof.")).toBeTruthy();
  // The articles are on the collection's page, not here.
  expect(screen.queryByText("Paying fees")).toBeNull();
  await fireEvent.press(row);
  expect(router.push).toHaveBeenCalledWith("/help/collection/fees");
});

test("a collection's page lists its articles and opens each", async () => {
  await show(<Collection />);
  await screen.findByText("Fees and payments", {}, { timeout: 8000 });
  expect(screen.getByText("2 articles")).toBeTruthy();
  expect(screen.getByText("Pay online or at the bank.")).toBeTruthy();
  expect(screen.queryByText("Your first day")).toBeNull();
  await fireEvent.press(screen.getByTestId("help-article-receipts"));
  expect(router.push).toHaveBeenCalledWith("/help/article/receipts");
  expect(asked).toEqual(["/help/library"]);
});

test("a collection that is not there says so", async () => {
  mockSlug = "moved";
  await show(<Collection />);
  expect(await screen.findByText("There is no collection here", {}, { timeout: 8000 })).toBeTruthy();
});
