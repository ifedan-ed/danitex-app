// The photosynthesis journey's stops on the phone: each reaches its goal by
// the learner's own taps (and only then tells the journey it is done), and
// the mastery check marks all eight, shows every answer with its reason and
// keeps the attempt as the website does (a check outcome, passed when all
// eight are right).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import { configure } from "@/api/client";
import { CalvinPart } from "@/features/labs/photosynthesis/CalvinPart";
import { CheckPart } from "@/features/labs/photosynthesis/CheckPart";
import { EnergyPart } from "@/features/labs/photosynthesis/EnergyPart";
import { snapTo } from "@/features/labs/photosynthesis/kit";
import { LeafZoom } from "@/features/labs/photosynthesis/LeafZoom";
import { deal, perCheck } from "@/features/labs/photosynthesis/questions";
import { SpectrumPart } from "@/features/labs/photosynthesis/SpectrumPart";
import { StarchTestPart } from "@/features/labs/photosynthesis/StarchTestPart";
import { photosynthesisProgress } from "@/features/labs/stores";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(async () => {
  // The phone asks for less motion: the bubbles and the sucrose stay still
  // (a loop of frames never lets a test settle); the Calvin test runs its
  // turns' animations itself with its own clock, below.
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    if (String(url).endsWith("/api/v1/auth/me")) return reply({ id: 42, name: "Ada", email: "ada@example.com" });
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
  await AsyncStorage.clear();
  photosynthesisProgress.forget();
});

const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;

test("a slider's value is held to its range and its step", () => {
  expect(snapTo(0.0412, 0, 0.2, 0.005)).toBe(0.04);
  expect(snapTo(-3, 0, 50, 1)).toBe(0);
  expect(snapTo(51, 0, 50, 1)).toBe(50);
});

test("into the leaf: done only once zoomed all the way to a chloroplast", async () => {
  const done = jest.fn();
  await render(<LeafZoom onDone={done} />);
  await fireEvent.press(screen.getByTestId("zoom-in"));
  await fireEvent.press(screen.getByTestId("zoom-in"));
  expect(done).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("zoom-chloroplast"));
  expect(done).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId("goal-done")).toBeTruthy();
  // Each part's note is there to read: the thylakoid membrane's, tapped in the list.
  await fireEvent.press(screen.getByText("Thylakoid membrane"));
  expect(screen.getByText(/light-dependent stage happens: light is absorbed/)).toBeTruthy();
});

test("why leaves are green: red, blue and green light must all be shone", async () => {
  const done = jest.fn();
  await render(<SpectrumPart onDone={done} />);
  await fireEvent.press(screen.getByTestId("colour-red"));
  expect(done).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("colour-blue"));
  expect(done).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Chlorophyll absorbs blue light strongly/)).toBeTruthy();
});

test("the Calvin cycle: one glucose made, then the light off shows the cycle stop", async () => {
  jest.useFakeTimers();
  try {
    const done = jest.fn();
    await render(<CalvinPart onDone={done} />);
    for (let i = 0; i < 6; i++) {
      await fireEvent.press(screen.getByTestId("fix"));
      // Each turn is drawn over a little over two seconds.
      await act(async () => { jest.advanceTimersByTime(2600); });
    }
    expect(screen.getByText(/One glucose made from 6 CO₂/)).toBeTruthy();
    expect(done).not.toHaveBeenCalled();
    await fireEvent(screen.getByRole("switch", { name: "Light on the leaf" }), "press");
    // In the dark nothing tops the stroma up: its one glucose's worth of ATP
    // and NADPH lasts six more turns, and the seventh finds none.
    for (let i = 0; i < 6; i++) {
      await fireEvent.press(screen.getByTestId("fix"));
      await act(async () => { jest.advanceTimersByTime(2600); });
    }
    expect(done).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("fix"));
    expect(screen.getByText(/there is no ATP or NADPH left/)).toBeTruthy();
    expect(done).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

test("where the energy goes: all four paths for glucose", async () => {
  const done = jest.fn();
  await render(<EnergyPart onDone={done} />);
  for (const f of ["move", "build"]) await fireEvent.press(screen.getByTestId(`fate-${f}`));
  expect(done).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("fate-burn"));
  expect(done).toHaveBeenCalledTimes(1);
});

test("testing a leaf for starch: a fair test, then the right conclusion", async () => {
  const done = jest.fn();
  await render(<StarchTestPart onDone={done} />);
  for (const a of ["destarch", "setup", "sunlight", "pick", "lightFlame", "boil", "flameOff", "ethanol", "rinse", "iodine"]) {
    await fireEvent.press(screen.getByTestId(`do-${a}`));
  }
  expect(screen.getByText("A fair test. What does it show?")).toBeTruthy();
  await fireEvent.press(screen.getByText(/Only the parts that had chlorophyll made starch/));
  await fireEvent.press(screen.getByTestId("conclusion-check"));
  expect(done).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Right\. Green parts turned blue-black/)).toBeTruthy();
});

test("ethanol near a lit flame is refused, with the reason", async () => {
  await render(<StarchTestPart onDone={() => {}} />);
  for (const a of ["destarch", "setup", "sunlight", "pick", "lightFlame", "boil", "ethanol"]) await fireEvent.press(screen.getByTestId(`do-${a}`));
  expect(screen.getAllByText(/Ethanol is flammable: its vapour catches fire/).length).toBeGreaterThan(0);
});

test("the mastery check: all eight right is mastery, kept on the phone, each answer explained", async () => {
  const seed = 1234;
  const dealt = deal(seed);
  await render(wrap(<CheckPart now={() => seed} />));
  // Wait for the signed-in person, so the attempt is kept under their id.
  await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
  for (let i = 0; i < perCheck; i++) {
    await fireEvent.press(screen.getByTestId(`option-${dealt[i]!.answer}`));
    await fireEvent.press(screen.getByTestId(i < perCheck - 1 ? "check-next" : "check-finish"));
  }
  expect(screen.getByText("Mastered")).toBeTruthy();
  expect(screen.getByText(/All eight right/)).toBeTruthy();
  expect(screen.getByText(dealt[0]!.why)).toBeTruthy();
  await waitFor(async () => {
    const kept = JSON.parse((await AsyncStorage.getItem("danitex.photosynthesis.42")) ?? "{}");
    expect(kept.check).toMatchObject({ checks: 1 });
    expect(kept.check.mastered).toBeTruthy();
  });
});

test("the mastery check: a wrong answer is not mastery, and the right one is shown", async () => {
  const seed = 99;
  const dealt = deal(seed);
  await render(wrap(<CheckPart now={() => seed} />));
  for (let i = 0; i < perCheck; i++) {
    const pick = i === 0 ? (dealt[i]!.answer + 1) % 4 : dealt[i]!.answer;
    await fireEvent.press(screen.getByTestId(`option-${pick}`));
    await fireEvent.press(screen.getByTestId(i < perCheck - 1 ? "check-next" : "check-finish"));
  }
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByText(new RegExp(`The answer is ${"ABCD"[dealt[0]!.answer]}:`))).toBeTruthy();
});
