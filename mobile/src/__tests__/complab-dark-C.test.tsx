// The computer labs' inside, networks, databases and browser screens in dark
// mode: the lab around a program follows the phone, the drawings take the
// website's dark lab colours, and the simulated programs (the database and
// the browser windows) stay light, as the real programs look.
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { BrowserApp } from "@/features/labs/computer/browser/BrowserApp";
import { guided as browserTasks } from "@/features/labs/computer/browser/tasks";
import { DatabaseApp } from "@/features/labs/computer/databases/DatabaseApp";
import { guided as dbTasks } from "@/features/labs/computer/databases/tasks";
import { BuildBench } from "@/features/labs/computer/inside/InsideLab";
import { NetApp } from "@/features/labs/computer/networks/NetApp";
import { ScopeQuiz } from "@/features/labs/computer/networks/ScopeQuiz";
import { quizOf, scopeItems } from "@/features/labs/computer/networks/scopes";
import { guided as netTasks } from "@/features/labs/computer/networks/tasks";
import { contrast, palettes, SchemeProvider } from "@/lib/theme";

jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: jest.fn() }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const dark = palettes.dark;
const light = palettes.light;
const inDark = (children: ReactNode) => render(<SchemeProvider scheme="dark">{children}</SchemeProvider>);
const inLight = (children: ReactNode) => render(<SchemeProvider scheme="light">{children}</SchemeProvider>);
// An SVG fill as react-native-svg holds it: one ARGB number.
const argb = (rgb: string, alpha: number) => ((Math.round(alpha * 255) << 24) | parseInt(rgb.slice(1), 16)) >>> 0;
const fillOf = (id: string) => (screen.getByTestId(id).props.fill as { payload: number }).payload;

test("the parts tray is on the dark card, and a place to fit a part is tinted with the dark scheme's colour", async () => {
  await inDark(<BuildBench aided />);
  expect(screen.getByTestId("part-psu")).toHaveStyle({ backgroundColor: dark.card });
  await fireEvent.press(screen.getByTestId("part-psu"));
  expect(fillOf("hot-psu-bay")).toBe(argb(dark.primary, 0.06));
});

test("in light the tray and the tint are as they always were", async () => {
  await inLight(<BuildBench aided />);
  expect(screen.getByTestId("part-psu")).toHaveStyle({ backgroundColor: "#ffffff" });
  await fireEvent.press(screen.getByTestId("part-psu"));
  // rgba(31,107,79,0.06), the old tint, now written as #rrggbbaa.
  expect(fillOf("hot-psu-bay")).toBe(argb("#1f6b4f", 0.06));
});

test("the network desk takes the website's dark desk, and the tray the dark card", async () => {
  const net = netTasks[0]!.start().net;
  await inDark(<NetApp net={net} onChange={() => {}} />);
  expect(screen.getByTestId("net-desk")).toHaveStyle({ backgroundColor: "#161d21" });
  expect(screen.getByTestId("tray-pc")).toHaveStyle({ backgroundColor: dark.card });
});

test("a network named right is marked on the dark ok colour with words that read on it", async () => {
  const item = scopeItems[0]!;
  const quiz = { ...quizOf([item.id]), answers: { [item.id]: item.scope } };
  await inDark(<ScopeQuiz quiz={quiz} onChange={() => {}} />);
  const button = screen.getByTestId(`scope-${item.id}-${item.scope}`);
  expect(button).toHaveStyle({ backgroundColor: dark.ok });
  expect(contrast(dark.ok, dark.bg)).toBeGreaterThanOrEqual(4.5);
  expect(screen.getByText(item.scope)).toHaveStyle({ color: dark.bg });
});

test("the database program stays light in dark mode, as the real program looks", async () => {
  await inDark(<DatabaseApp db={dbTasks[0]!.start()} onChange={() => {}} />);
  expect(screen.getByTestId("database")).toHaveStyle({ backgroundColor: light.card });
});

test("the browser stays light in dark mode, as a real browser looks", async () => {
  await inDark(<BrowserApp b={browserTasks.find((t) => !t.start().parts)!.start()} onChange={() => {}} />);
  expect(screen.getByLabelText("Web browser")).toHaveStyle({ backgroundColor: light.card });
});
