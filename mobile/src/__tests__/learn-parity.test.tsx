// Learn on the phone against the website's Learn pages (the parity audit of
// 2026-11-15): a lesson's worked problems with their whole working, a
// subject's lesson badges, topic menu and Practise, the Learn tab's level
// chips and "Alongside your lessons", the videos' clear and Show all
// videos, a science lab's Lesson, and the computer labs' topics and the
// way to the SQL and spreadsheet practicals.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Learn from "@/app/(app)/(tabs)/learn";
import ComputerLabs from "@/app/(app)/learn/labs/computer/index";
import ComputerPracticals from "@/app/(app)/learn/labs/computer/practicals";
import ScienceLabs from "@/app/(app)/learn/labs/science";
import Lesson from "@/app/(app)/learn/lesson/[id]";
import SubjectLessons from "@/app/(app)/learn/subject/[id]";
import Videos from "@/app/(app)/learn/videos";
import { headingIndex } from "@/features/learn/lessons";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
jest.mock("expo-audio", () => ({ RecordingPresets: {}, requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(), useAudioRecorder: () => ({}) }));

const reply = (data: unknown, status = 200) => ({ status, ok: status < 300, json: async () => data, text: async () => JSON.stringify(data) }) as Response;
const noEdit = { platform: false, school: false, videos: false };
const summary = (id: number, title: string, extra: object = {}) => ({ id, title, summary: "", topic_id: 2, subject_id: 3, term: 0, week: 0, sort_order: 0,
  status: "published", bank: "platform", slug: `l${id}`, target_ids: [], updated_at: "", ...extra });
const subjects = { subjects: [
  { id: 3, name: "Physics", slug: "physics", readings: 3, levels: [{ name: "JSS1", slug: "jss1", target_id: 8, readings: 2, scheduled: 2 }, { name: "SS1", slug: "ss1", target_id: 9, readings: 1, scheduled: 0 }] },
  { id: 4, name: "Chemistry", slug: "chemistry", readings: 0, levels: [] },
], can_edit: noEdit };

let routes: Record<string, (u: URL) => unknown>;
beforeEach(() => {
  mockParams = {};
  for (const f of ["push", "replace", "navigate"] as const) (router[f] as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  routes = {
    "/api/v1/auth/me": () => ({ id: 1, name: "Ada Obi" }),
    "/api/v1/readings/subjects": () => subjects,
    "/api/v1/qbank/topics": () => [{ id: 1, name: "Motion", parent_id: null }, { id: 2, name: "Kinematics", parent_id: 1 }, { id: 5, name: "Waves", parent_id: null }],
    "/api/v1/qbank/targets": () => [],
    "/api/v1/videos/subjects": () => [{ id: 3, name: "Physics" }],
    "/api/v1/videos/search": () => [],
    "/api/v1/library": () => [],
    "/api/v1/prep/sessions/available": () => ({ available: 0 }),
  };
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = new URL(String(url));
    const route = routes[u.pathname];
    if (route) return reply(route(u));
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
});

async function show(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}>{ui}</QueryClientProvider></SafeAreaProvider>);
  return async () => { await view.unmount(); client.clear(); };
}

describe("a lesson's worked problems", () => {
  const working = { correct_answer: "3/4", explanation: "Divide top and bottom by 2.", explanation_image_key: null, key_points: ["Cancel common factors"] };
  beforeEach(() => {
    mockParams = { id: "5" };
    routes["/api/v1/readings/5"] = () => ({ ...summary(5, "Fractions"), body: "## Simplifying\n\nText.", images: {}, image_sizes: {}, videos: [],
      worked_problems: [
        { id: 41, model_answer: "", question: { id: 41, stem: "Simplify 6/8.", options: ["1/2", "3/4", "2/3", "6/8"], stem_image_key: null }, working },
        { id: 42, model_answer: "A long essay answer.", question: { id: 42, stem: "Explain cancelling.", options: [], stem_image_key: null },
          working: { correct_answer: "", explanation: "", key_points: [] } },
      ] });
    routes["/api/v1/readings"] = () => ({ readings: [summary(5, "Fractions")], more: false, topic_videos: {}, can_edit: noEdit });
  });

  test("shows the options, then the answer, explanation and key points behind Show the working", async () => {
    const close = await show(<Lesson />);
    const first = await screen.findByTestId("worked-41", {}, slow);
    for (const o of ["1/2", "3/4", "2/3", "6/8"]) expect(within(first).getByText(o)).toBeTruthy();
    expect(within(first).queryByText("Divide top and bottom by 2.")).toBeNull();
    expect(within(first).queryByTestId("worked-right")).toBeNull();
    await fireEvent.press(within(first).getByTestId("worked-toggle"));
    expect(within(first).getByText("B. 3/4")).toBeTruthy();
    expect(within(first).getByText("Divide top and bottom by 2.")).toBeTruthy();
    expect(within(first).getByText("Cancel common factors")).toBeTruthy();
    // The right option is marked once the working is open.
    expect(within(first).getByTestId("worked-right")).toBeTruthy();
    expect(within(first).getByText("Hide the working")).toBeTruthy();
    await close();
  });

  test("an essay's working is its model answer, with no answer line", async () => {
    const close = await show(<Lesson />);
    const essay = await screen.findByTestId("worked-42", {}, slow);
    await fireEvent.press(within(essay).getByTestId("worked-toggle"));
    expect(within(essay).getByText("Model answer")).toBeTruthy();
    expect(within(essay).getByText("A long essay answer.")).toBeTruthy();
    expect(within(essay).queryByText("The answer:")).toBeNull();
    await close();
  });
});

test("a link opens a lesson at a heading by the website's anchor", () => {
  const body = "## Theory\n\nWhy.\n\n### Practical work\n\nDo it.\n\n## Practical work\n\nAgain.";
  expect(headingIndex(body, "practical-work")).toBe(1);
  expect(headingIndex(body, "theory")).toBe(0);
  expect(headingIndex(body, "results")).toBe(-1);
  expect(headingIndex(body, undefined)).toBe(-1);
});

describe("a subject's lessons", () => {
  beforeEach(() => { mockParams = { id: "3" }; });

  test("badges a school's own lesson and a topic's videos, and lists the topics in the menu", async () => {
    routes["/api/v1/readings"] = () => ({ readings: [summary(10, "Speed", { bank: "school" }), summary(11, "Sound", { topic_id: 5 })], more: false,
      topic_videos: { 2: 2 }, can_edit: noEdit });
    const close = await show(<SubjectLessons />);
    const speed = await screen.findByTestId("lesson-10", {}, slow);
    expect(within(speed).getByText("Your school")).toBeTruthy();
    expect(within(speed).getByText("2 videos")).toBeTruthy();
    expect(within(screen.getByTestId("lesson-11")).queryByText(/video/i)).toBeNull();
    await fireEvent.press(screen.getByTestId("subject-menu-open"));
    const menu = await screen.findByTestId("subject-menu", {}, slow);
    expect(within(menu).getByText("Motion")).toBeTruthy();
    expect(within(menu).getByText("Waves")).toBeTruthy();
    await close();
  });

  test("with no lessons, offers Practise, which opens the builder on the subject", async () => {
    routes["/api/v1/readings"] = () => ({ readings: [], more: false, topic_videos: {}, can_edit: noEdit });
    const close = await show(<SubjectLessons />);
    await fireEvent.press(await screen.findByTestId("subject-practise", {}, slow));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/prep/start", params: { subject: "3" } });
    // One section or none needs no menu.
    expect(screen.queryByTestId("subject-menu-open")).toBeNull();
    await close();
  });
});

test("the Learn tab: a level's chip opens the subject at it; the website's three tiles", async () => {
  const close = await show(<Learn />);
  // Only a level with a scheme of work gets a chip, as on the website.
  await fireEvent.press(await screen.findByTestId("subject-3-level-jss1", {}, slow));
  expect(screen.queryByTestId("subject-3-level-ss1")).toBeNull();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/learn/subject/[id]", params: { id: "3", level: "jss1" } });
  await fireEvent.press(screen.getByTestId("learn-practical"));
  expect(router.push).toHaveBeenCalledWith("/prep/practicals");
  await fireEvent.press(screen.getByTestId("learn-practise"));
  expect(router.push).toHaveBeenCalledWith("/prep/start");
  await fireEvent.press(screen.getByTestId("learn-tutor"));
  expect(router.navigate).toHaveBeenCalledWith("/tutor");
  await close();
});

test("videos: clear the search, and Show all videos when nothing matches", async () => {
  const video = { id: 1, title: "Waves", subject_id: 3, subject_name: "Physics", topic_name: "Waves", duration_seconds: 90, captions: ["en", "yo"] };
  routes["/api/v1/videos/search"] = (u) => (u.searchParams.get("q") ? [] : [video]);
  const close = await show(<Videos />);
  // The card says which languages its captions are in.
  expect(await screen.findByText("Captions: English, Yoruba", {}, slow)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("videos-search"), "zzz");
  const all = await screen.findByTestId("videos-show-all", {}, slow);
  expect(screen.getByText("No videos match “zzz”")).toBeTruthy();
  await fireEvent.press(all);
  expect(screen.getByTestId("videos-search").props.value).toBe("");
  await screen.findByTestId("video-1", {}, slow);
  await fireEvent.changeText(screen.getByTestId("videos-search"), "wav");
  await fireEvent.press(screen.getByTestId("videos-clear"));
  expect(screen.getByTestId("videos-search").props.value).toBe("");
  await close();
});

test("videos keep the subject and search when requesting the next page", async () => {
  const calls: URL[] = [];
  const rows = Array.from({ length: 41 }, (_, index) => ({ id: index + 1, title: `Wave ${index + 1}`,
    subject_id: 3, subject_name: "Physics", topic_name: "Waves", duration_seconds: 90 }));
  routes["/api/v1/videos/search"] = (u) => {
    calls.push(u);
    if (u.searchParams.get("q") !== "wave" || u.searchParams.get("subject_id") !== "3") return [];
    const start = Number(u.searchParams.get("offset"));
    return rows.slice(start, start + Number(u.searchParams.get("limit")));
  };
  const close = await show(<Videos />);
  await fireEvent.press(await screen.findByTestId("videos-subject-3", {}, slow));
  await fireEvent.changeText(screen.getByTestId("videos-search"), "wave");
  await fireEvent.press(await screen.findByTestId("videos-more", {}, slow));
  await waitFor(() => expect(screen.queryByTestId("videos-more")).toBeNull(), slow);
  const last = calls[calls.length - 1].searchParams;
  expect([last.get("offset"), last.get("subject_id"), last.get("q")]).toEqual(["40", "3", "wave"]);
  expect(screen.getByTestId("video-1")).toBeTruthy();
  await close();
});

test("a science lab's Lesson opens its reading at Practical work, or says there is none", async () => {
  const lab = (id: number, topic: number | null) => ({ question_id: id, kind: "pendulum", name: "Find g", title: `Pendulum ${id}`, subject_id: 3, subject: "Physics", topic: "Motion", topic_id: topic });
  routes["/api/v1/prep/labs"] = () => [lab(1, 2), lab(2, 6), lab(3, null)];
  routes["/api/v1/readings/for-topic"] = (u) => ({ reading: u.searchParams.get("topic_id") === "2" ? summary(5, "Pendulums") : null });
  const close = await show(<ScienceLabs />);
  await fireEvent.press(await screen.findByTestId("lab-lesson-1", {}, slow));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: "/learn/lesson/[id]", params: { id: "5", at: "practical-work" } }), slow);
  await fireEvent.press(screen.getByTestId("lab-lesson-2"));
  expect(await screen.findByText("No lesson yet", {}, slow)).toBeTruthy();
  // A practical with no topic has no lesson to look for.
  expect(screen.queryByTestId("lab-lesson-3")).toBeNull();
  await close();
});

test("the computer labs name their topics and lead to the SQL and spreadsheet practicals", async () => {
  const close = await show(<ComputerLabs />);
  expect(await screen.findByText("Computer hardware · The system unit · Memory and storage · Booting", {}, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("complab-practicals"));
  expect(router.push).toHaveBeenCalledWith("/learn/labs/computer/practicals");
  await close();
});

test("the SQL and spreadsheet practicals list only the computing subjects", async () => {
  routes["/api/v1/prep/practicals"] = () => [
    { subject_id: 3, name: "Physics", slug: "physics", practicals: 40 },
    { subject_id: 14, name: "Data Processing", slug: "data-processing", practicals: 7 },
    { subject_id: 13, name: "Computer Studies", slug: "computer-studies", practicals: 1 },
  ];
  const close = await show(<ComputerPracticals />);
  await fireEvent.press(await screen.findByTestId("practicals-data-processing", {}, slow));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/prep/practicals/[subject]", params: { subject: "14", name: "Data Processing", count: "7" } });
  expect(screen.getByTestId("practicals-computer-studies")).toBeTruthy();
  expect(screen.queryByTestId("practicals-physics")).toBeNull();
  await close();
});
