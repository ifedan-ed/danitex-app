// A practical's own picture (its stem_image_key) in the app's practical
// card, under the question as on every other card, from the phone size of
// the bank's picture route; none drawn when it has none.
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { Practical } from "@/api/prep";
import { configure } from "@/api/client";
import { PracticalCard } from "@/features/prep/PracticalCard";

jest.setTimeout(60_000);

const key = `qbank/${"d".repeat(64)}.png`;
const task = (): Practical => ({
  aim: "To find the focal length.", apparatus: [], procedure: [], asks_precautions: false, auto_marks: 2, hand_marks: 0,
  steps: [{ prompt: "Work out the focal length.", kind: "number", unit: "cm", marks: 2 }],
} as unknown as Practical);
const wrap = (node: React.ReactNode) => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>;
};

beforeEach(() => {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
});

test("the question's picture is drawn under the stem", async () => {
  await render(wrap(<PracticalCard practical={task()} stem="Find the focal length of the lens shown." imageKey={key}
    imageSize={{ width: 600, height: 400 }} label="Practical" locked={false} submitLabel="Check" onAnswer={jest.fn()} />));
  const img = screen.getByLabelText("The question's picture");
  const [src] = img.props.source as { uri: string }[];
  expect(src.uri).toBe(`https://app.danitex.org/api/v1/qbank/images/${key}?size=phone`);
});

test("a practical with no picture draws none", async () => {
  await render(wrap(<PracticalCard practical={task()} stem="Find the focal length." label="Practical" locked={false} submitLabel="Check" onAnswer={jest.fn()} />));
  expect(screen.queryByTestId("question-image")).toBeNull();
});
