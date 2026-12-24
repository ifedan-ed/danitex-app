// An Electricity lesson in dark mode: its words, its panel and the circuit
// board take the dark palette, and light keeps the board's near-white ground.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { Lesson } from "@/features/labs/electricity/Lesson";
import { lessonOf } from "@/features/labs/electricity/lessons";
import { electricityProgress } from "@/features/labs/stores";
import { palettes, SchemeProvider, type Scheme } from "@/lib/theme";

// The moving dots are still, as for a phone set to reduce motion.
jest.mock("react-native/Libraries/Components/AccessibilityInfo/AccessibilityInfo", () => ({
  __esModule: true,
  default: { isReduceMotionEnabled: () => Promise.resolve(true), addEventListener: () => ({ remove: () => {} }) },
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

beforeEach(async () => {
  await AsyncStorage.clear();
  electricityProgress.forget();
  configure({ origin: "https://app.danitex.org", tokens: { access: "t", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async () => { throw new Error("no network in this test"); }) as typeof fetch;
});

const open = async (scheme: Scheme) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(["me"], { id: 7 });
  await electricityProgress.read(7);
  await render(
    <SchemeProvider scheme={scheme}>
      <QueryClientProvider client={client}>
        <Lesson lesson={lessonOf("basics")!} seed={7} />
      </QueryClientProvider>
    </SchemeProvider>,
  );
};

test("the lesson's words, panel and board are dark in dark mode", async () => {
  await open("dark");
  const d = palettes.dark;
  expect(screen.getByText(lessonOf("basics")!.name)).toHaveStyle({ color: d.text });
  expect(screen.getByLabelText("Learn")).toHaveStyle({ backgroundColor: d.card });
  const boards = screen.getAllByTestId("circuit-board");
  expect(boards.length).toBeGreaterThan(0);
  for (const b of boards) {
    await fireEvent(b, "layout", { nativeEvent: { layout: { width: 358, height: 230 } } });
    expect(b).toHaveStyle({ backgroundColor: d.input });
  }
});

test("light mode keeps the board's near-white ground and the light text", async () => {
  await open("light");
  expect(screen.getByText(lessonOf("basics")!.name)).toHaveStyle({ color: palettes.light.text });
  for (const b of screen.getAllByTestId("circuit-board")) expect(b).toHaveStyle({ backgroundColor: "#fbfdfc" });
});
