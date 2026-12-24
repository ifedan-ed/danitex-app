// The Learn screens in dark mode: the labs' home pages, the library, the
// lesson's worked problems and the chapter reader follow the scheme, light
// keeps its values exactly, and what sits on a paper ground (the
// photosynthesis stage) keeps its dark ink.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import ChapterPage from "@/app/(app)/learn/book/[slug]/[chapter]";
import VirtualLabs from "@/app/(app)/learn/labs";
import Electricity from "@/app/(app)/learn/labs/electricity";
import PhotosynthesisJourney from "@/app/(app)/learn/labs/photosynthesis";
import Library from "@/app/(app)/learn/library";
import { configure } from "@/api/client";
import { BrandProvider } from "@/lib/brand";
import { ps } from "@/features/labs/photosynthesis/palette";
import { contrast, mix, palettes, SchemeProvider, type Scheme } from "@/lib/theme";

const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ slug: "the-mole", chapter: "one" }),
}));
jest.mock("expo-audio", () => ({
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(), setPlaybackRate: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false, currentTime: 0 }),
}));
jest.mock("@/features/labs/atlas/systems", () => ({ systems: [{ id: "circulatory", name: "Circulatory system" }] }));
// Lesson 1 of Electricity mastered, the first photosynthesis stop done.
jest.mock("@/features/labs/stores", () => ({
  photosynthesisProgress: { use: () => ({ progress: { leaf: { rounds: 1, checks: 0, mastered: null } }, record: jest.fn() }) },
  electricityProgress: { use: () => ({ progress: { basics: { rounds: 2, checks: 1, mastered: "2026-11-12T10:00:00Z" } }, record: jest.fn() }) },
  computerProgress: { use: () => ({ progress: {}, record: jest.fn() }) },
}));

const reply = (data: unknown) => ({ status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) }) as Response;

beforeEach(() => {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.includes("/prep/labs")) return reply([]);
    if (u.endsWith("/library/the-mole/read/one")) return reply({ index: 0, slug: "one", heading: "Where it came from", words: 30, body: "Nobody invented the mole.", blocks: ["Nobody invented the mole."], audio_ms: 14000 });
    if (u.endsWith("/library/the-mole/listen/one")) return reply({ duration_ms: 14000, voice: "nova", src: "/api/v1/library-audio/t0k3n", sentences: [{ plain: "Nobody invented the mole.", start_ms: 0, end_ms: 2000 }] });
    if (u.endsWith("/library/the-mole/contents")) return reply([{ slug: "one", index: 0, heading: "Where it came from", words: 30 }]);
    if (u.endsWith("/library/the-mole/highlights")) return reply([]);
    if (u.endsWith("/library/the-mole")) return reply({ slug: "the-mole", title: "The mole", may_read: true });
    if (u.includes("/library")) return reply([]);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

async function show(scheme: Scheme, page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  await render(
    <SchemeProvider scheme={scheme}><BrandProvider>
      <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}>{page}</QueryClientProvider></SafeAreaProvider>
    </BrandProvider></SchemeProvider>,
  );
}

const d = palettes.dark;
const l = palettes.light;

test("Virtual labs: the tracks are dark cards with dark text", async () => {
  await show("dark", <VirtualLabs />);
  expect(screen.getByTestId("vl-electricity")).toHaveStyle({ backgroundColor: d.card, borderColor: d.line });
  expect(screen.getByText("Electricity from the ground up")).toHaveStyle({ color: d.text });
  await screen.findByText("None in the bank yet", {}, slow);
});

test("Virtual labs: light keeps its values", async () => {
  await show("light", <VirtualLabs />);
  expect(screen.getByTestId("vl-electricity")).toHaveStyle({ backgroundColor: l.card });
  expect(screen.getByText("Electricity from the ground up")).toHaveStyle({ color: l.text });
  await screen.findByText("None in the bank yet", {}, slow);
});

test("Electricity: a mastered lesson is tinted on the dark card, its tick readable on the green", async () => {
  await show("dark", <Electricity />);
  const tint = mix(d.card, d.primary, 0.08);
  expect(screen.getByTestId("lesson-basics")).toHaveStyle({ backgroundColor: tint, borderColor: d.primaryLine });
  expect(screen.getByTestId("lesson-series")).toHaveStyle({ backgroundColor: d.card });
  expect(contrast(d.text, tint)).toBeGreaterThanOrEqual(7);
  expect(contrast(d.muted, tint)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(d.primaryFg, d.primary)).toBeGreaterThanOrEqual(4.5);
});

test("Electricity: light keeps its own tint", async () => {
  await show("light", <Electricity />);
  expect(screen.getByTestId("lesson-basics")).toHaveStyle({ backgroundColor: "#f7fbf9" });
});

test("Photosynthesis: the page follows the scheme; the hero on the paper stage keeps its dark ink", async () => {
  (globalThis.fetch as jest.Mock).mockResolvedValueOnce(reply([{ kind: "photosynthesis", question_id: 7 }]));
  await show("dark", <PhotosynthesisJourney />);
  await screen.findByText("Open the bench", {}, slow);
  expect(screen.getByText(/^Follow the energy in your food back to where it starts/)).toHaveStyle({ color: d.muted });
  expect(screen.getByText("Every meal began as sunlight")).toHaveStyle({ color: ps.ink });
  expect(screen.getByText(/^6CO₂/)).toHaveStyle({ color: ps.ink });
  expect(screen.getByText(/^with light energy/)).toHaveStyle({ color: ps.inkMuted });
  expect(contrast(ps.ink, ps.stage)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(ps.inkMuted, ps.stage)).toBeGreaterThanOrEqual(4.5);
  expect(screen.getByTestId("stop-colour")).toHaveStyle({ backgroundColor: d.card });
});

test("Library: the search field is the dark field ground with readable words", async () => {
  await show("dark", <Library />);
  const field = screen.getByLabelText("Search the library");
  expect(field).toHaveStyle({ color: d.text });
  expect(field.props.placeholderTextColor).toBe(d.subtle);
  await screen.findByText("No books on the shelf yet", {}, slow);
});

test("the chapter reader: its listening bar and contents follow the scheme", async () => {
  await show("dark", <ChapterPage />);
  await screen.findByTestId("listen-speed", {}, slow);
  expect(screen.getByText("0:00")).toHaveStyle({ color: d.subtle });
  await fireEvent.press(screen.getByTestId("chapter-contents"));
  const row = await screen.findByTestId("toc-one", {}, slow);
  expect(row.props.accessibilityState.selected).toBe(true);
  const toc = within(row).getByText("Where it came from", { exact: true });
  // The chapter open now is marked in the brand's colour on its soft ground.
  expect(toc).toHaveStyle({ color: d.primary });
  expect(screen.getByText("0:00")).toBeTruthy();
});
