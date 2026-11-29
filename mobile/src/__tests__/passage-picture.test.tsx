// A passage's picture in the app (PassageCard, the player's, the exam
// player's and the result's): above the words, sized from its stored size
// before it loads, from the phone size of the bank's picture route; a
// passage that is only a picture is shown whole, never folded to a strip.
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { PassageCard } from "@/features/prep/Player";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));

const key = `qbank/${"a".repeat(64)}.png`;
const wrap = (node: React.ReactNode) => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>;
};

// The card's parts in the order they are drawn: a picture, or the first
// words of a text.
type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
function order(node: Node | Node[] | null, out: string[] = []): string[] {
  if (!node) return out;
  if (Array.isArray(node)) {
    node.forEach((n) => order(n, out));
    return out;
  }
  if (node.props.testID === "question-image") out.push("picture");
  for (const c of node.children ?? []) {
    if (typeof c === "string") out.push(c);
    else order(c, out);
  }
  return out;
}

beforeEach(() => {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
});

test("a shared figure shows its picture whole, sized before it loads", async () => {
  await render(wrap(<PassageCard title="Figure 1: a speed-time graph" content="" imageKey={key} imageSize={{ width: 600, height: 400 }}
    kind="Figure" span="Questions 1–2 are on this figure" />));
  const img = screen.getByLabelText("The picture for Figure 1: a speed-time graph");
  // The phone size of the bank's route, with the token: the route decides
  // whether this learner may see it (a school's picture needs a member).
  const [src] = img.props.source as { uri: string; headers: Record<string, string> }[];
  expect(src.headers).toEqual({ Authorization: "Bearer A" });
  expect(src.uri).toBe(`https://app.danitex.org/api/v1/qbank/images/qbank/${"a".repeat(64)}.png?size=phone`);
  // Half its pixels wide (a phone shows two to a point), its own shape.
  expect(img.props.style).toMatchObject({ width: 300, height: 200 });
  expect(screen.getByLabelText("Open the picture for Figure 1: a speed-time graph")).toBeTruthy();
  // Nothing to read further: no fold, no "Read all".
  expect(screen.queryByText("Read all")).toBeNull();
  expect(screen.getByRole("button").props.accessibilityState).toMatchObject({ expanded: true });
});

test("with words too, the picture comes first and the words fold", async () => {
  const { toJSON } = await render(wrap(<PassageCard title="Table 1" content="The table gives the melting points of four metals."
    imageKey={key} imageSize={{ width: 800, height: 300 }} />));
  const parts = order(toJSON() as Node);
  const pic = parts.indexOf("picture");
  const text = parts.findIndex((p) => p.includes("melting points"));
  expect(pic).toBeGreaterThanOrEqual(0);
  expect(text).toBeGreaterThan(pic);
  expect(screen.getByText("Read all")).toBeTruthy();
});

test("without a picture nothing is drawn for one", async () => {
  await render(wrap(<PassageCard title="Passage I" content="The rains came early." imageKey={null} />));
  expect(screen.queryByTestId("question-image")).toBeNull();
});
