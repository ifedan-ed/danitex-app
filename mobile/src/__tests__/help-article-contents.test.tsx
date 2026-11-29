// A help article's contents, as the website's "On this page"
// (web/src/help/ArticlePage.tsx): its ## headings, listed when there are two
// or more, each scrolling to where the reader drew it (the lesson's way:
// ReadingView's onHeadingAt); and its collection, opening the collection's
// page.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import { configure } from "@/api/client";
import Article from "@/app/(app)/help/article/[slug]";
import { articleContents } from "@/features/shared/help";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ slug: "pay-fees" }),
}));
jest.mock("expo-audio", () => ({ RecordingPresets: {}, requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(), useAudioRecorder: () => ({}) }));

const article = {
  slug: "pay-fees", title: "Paying fees", summary: "Online or at the bank.", collection: "fees", updated: "2026-11-01", pictures: [], related: [],
  body: "Intro.\n\n## Online\n\nPay with a card.\n\n### By card\n\nThe card.\n\n## At the bank\n\nTake the slip.",
};
const library = {
  collections: [{ slug: "fees", title: "Fees and payments", blurb: "", icon: "credit-card", articles: ["pay-fees"] }],
  articles: [{ slug: "pay-fees", title: "Paying fees", summary: "", collection: "fees", updated: "2026-11-01" }],
};
const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  (router.push as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    if (u === "/help/articles/pay-fees") return reply(article);
    if (u === "/help/library") return reply(library);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = () => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Article /></QueryClientProvider>
  </SafeAreaProvider>);

test("the contents are the ## headings, by their place among all headings, and only two or more", () => {
  // "By card" (###) is heading 1, so "At the bank" is 2: ReadingView counts every heading.
  expect(articleContents(article.body)).toEqual([{ k: 0, text: "Online" }, { k: 2, text: "At the bank" }]);
  expect(articleContents("## Only one\n\nText.")).toEqual([]);
  expect(articleContents("No headings.")).toEqual([]);
  // A heading in a code block is not one.
  expect(articleContents("```\n## not\n```\n\n## A\n\n## B")).toEqual([{ k: 0, text: "A" }, { k: 1, text: "B" }]);
});

test("a tap on an entry scrolls to where its heading is drawn", async () => {
  const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
  await show();
  expect(await screen.findByText("On this page", {}, slow)).toBeTruthy();
  // The body starts 100 down the page; "At the bank" is drawn 600 into the reader.
  await fireEvent(screen.getByText("On this page"), "layout", { nativeEvent: { layout: { x: 0, y: 100, width: 390, height: 20 } } });
  const drawn = screen.getAllByText("At the bank");
  await fireEvent(drawn[drawn.length - 1], "layout", { nativeEvent: { layout: { x: 0, y: 600, width: 390, height: 30 } } });
  await fireEvent.press(screen.getByTestId("toc-2"));
  expect(scrollTo).toHaveBeenCalledWith({ y: 692, animated: true });
  scrollTo.mockRestore();
});

test("its collection opens the collection's page", async () => {
  await show();
  await fireEvent.press(await screen.findByTestId("article-collection", {}, slow));
  expect(router.push).toHaveBeenCalledWith("/help/collection/fees");
});
