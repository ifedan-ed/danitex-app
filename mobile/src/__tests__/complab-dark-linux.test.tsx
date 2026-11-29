// Dark mode in Inside Linux: the lab's frame, part chips and the box for an
// answer read off the computer follow the phone's scheme, while the
// pretend Ubuntu screen keeps Ubuntu's own look (its black top bar) in both,
// as the other computer labs keep their pretend programs (complab-dark-D).
import type { ReactElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { labOf } from "@/features/labs/computer/catalogue";
import { LinuxLab } from "@/features/labs/computer/linux/LinuxLab";
import { palettes, SchemeProvider, type Scheme } from "@/lib/theme";

jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: jest.fn() }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const inScheme = (scheme: Scheme, ui: ReactElement) => render(<SchemeProvider scheme={scheme}>{ui}</SchemeProvider>);
const style = (id: string) => screen.getByTestId(id);

// Files' first practice job asks for a file's full path, so it has the box.
async function openAnswerJob(scheme: Scheme) {
  await inScheme(scheme, <LinuxLab lab={labOf("linux")!} seed={0} />);
  await fireEvent.press(screen.getByTestId("part-files"));
  await fireEvent.press(screen.getByTestId("tab-practise"));
}

test.each(["light", "dark"] as const)("in %s, the frame and the answer box follow the scheme and Ubuntu keeps its own look", async (scheme) => {
  const p = palettes[scheme];
  await openAnswerJob(scheme);
  expect(style("tab-practise")).toHaveStyle({ backgroundColor: p.primary });
  expect(style("tab-learn")).toHaveStyle({ backgroundColor: p.card });
  expect(style("answer")).toHaveStyle({ backgroundColor: p.input, color: p.text, borderColor: p.borderStrong });
  expect(style("ubuntu")).toHaveStyle({ backgroundColor: "#000" });
});
