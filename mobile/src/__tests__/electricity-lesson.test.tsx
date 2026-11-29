// A lesson of Electricity from the ground up on the phone, worked as a
// learner works it: the practice jobs built on the board by choosing a part
// in the tray and tapping a gap, each ticked off by the same solver as the
// website; finishing them all is kept as a practice in the learner's own
// progress; a mastery check answered wrongly is kept as a check not passed.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import type { Board, Spec } from "@/features/labs/electricity/circuit";
import { Lesson } from "@/features/labs/electricity/Lesson";
import { CHECK_ALONE } from "@/features/labs/electricity/lesson";
import { lessonOf } from "@/features/labs/electricity/lessons";
import { tasks, type Task } from "@/features/labs/electricity/tasks";
import { electricityProgress } from "@/features/labs/stores";

// The moving dots are still, as for a phone set to reduce motion: the tests
// look at what the circuit does, not at frames of its animation.
jest.mock("react-native/Libraries/Components/AccessibilityInfo/AccessibilityInfo", () => ({
  __esModule: true,
  default: { isReduceMotionEnabled: () => Promise.resolve(true), addEventListener: () => ({ remove: () => {} }) },
}));
jest.mock("expo-router",() => ({ router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

function reply(body: unknown, code = 200) {
  return { status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } } as unknown as Response;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  electricityProgress.forget();
  configure({ origin: "https://app.danitex.org", tokens: { access: "t", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    if (String(url).includes("/auth/me")) return reply({ id: 7, email: "ada@example.com", name: "Ada Obi" });
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
});

const open = async (id: "basics" | "energy") => {
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <Lesson lesson={lessonOf(id)!} seed={7} />
    </QueryClientProvider>,
  );
};

// The board draws its gaps once it knows its width, as on a phone.
const lay = async () => { for (const b of screen.getAllByTestId("circuit-board")) await fireEvent(b, "layout", { nativeEvent: { layout: { width: 358, height: 230 } } }); };

async function put(specs: readonly Spec[]) {
  for (const [kind, edge] of specs) {
    await fireEvent.press(screen.getByTestId(`tray-${kind}`));
    await fireEvent.press(screen.getByTestId(`gap-${edge}`));
  }
}

// Turn a job's starting board into its written solution, by taps.
async function doJob(task: Task) {
  await lay();
  const want = new Map(task.solution.map((s) => [s[1], s[0]]));
  for (const p of task.start as Board) {
    if (want.get(p.edge) === p.kind) continue;
    await fireEvent.press(screen.getByTestId(`gap-${p.edge}`));
    await fireEvent.press(screen.getByText("Take it off the board"));
  }
  const have = new Map((task.start as Board).map((p) => [p.edge, p.kind]));
  await put(task.solution.filter((s) => have.get(s[1]) !== s[0]));
}

test("each practice job is built on the board and ticked off; all three are kept as a practice", async () => {
  await open("basics");
  await fireEvent.press(screen.getByText("Practise"));
  const jobs = tasks.basics.practice;
  for (const [i, job] of jobs.entries()) {
    expect(screen.getByText(job.ask)).toBeTruthy();
    expect(screen.queryByText("Done: the circuit does what was asked.")).toBeNull();
    await doJob(job);
    expect(await screen.findByText("Done: the circuit does what was asked.")).toBeTruthy();
    if (i + 1 < jobs.length) await fireEvent.press(screen.getByText("Next job"));
  }
  expect(screen.getByText("On to the questions")).toBeTruthy();
  await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem("danitex.electricity.7")) ?? "{}").basics?.rounds).toBe(1));
});

test("a wrong placement is refused in words, and a short circuit is said", async () => {
  await open("basics");
  await fireEvent.press(screen.getByText("Practise"));
  await lay();
  // The tray has three cells: a fourth is refused, and the board says why.
  await put([["cell", "v11"], ["cell", "v13"], ["cell", "v14"], ["cell", "v12"]]);
  expect(screen.getByText("There are only 3 cells in the tray.")).toBeTruthy();
  for (const edge of ["v12", "v13", "v14"]) {
    await fireEvent.press(screen.getByTestId(`gap-${edge}`));
    if (edge !== "v12") await fireEvent.press(screen.getByText("Take it off the board"));
  }
  // A wire straight round from + to −: the board says it is a short circuit.
  await put([["wire", "h11"], ["wire", "v12"], ["wire", "h21"]]);
  expect(screen.getByLabelText("The circuit")).toHaveTextContent(/Short circuit/);
});

test("a mastery check with a wrong answer is not mastery, and says what was missed", async () => {
  await open("energy");
  await fireEvent.press(screen.getByText("Mastery check"));
  await fireEvent.press(screen.getByTestId("start-check"));
  for (let i = 0; i < CHECK_ALONE; i++) {
    const box = screen.queryByTestId("answer");
    if (box) await fireEvent.changeText(box, "123456789");
    else await fireEvent.press(screen.getAllByRole("radio")[0]!);
    await fireEvent.press(screen.getByTestId("answer-check"));
  }
  expect(screen.getByText(/^Not yet\./)).toBeTruthy();
  expect(screen.getByLabelText("What you missed")).toBeTruthy();
  await waitFor(async () => {
    const kept = JSON.parse((await AsyncStorage.getItem("danitex.electricity.7")) ?? "{}").energy;
    expect(kept).toEqual({ rounds: 0, checks: 1, mastered: null });
  });
});
