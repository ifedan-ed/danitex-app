// Dark mode in the computer labs' frame and their office programs: the
// lab's frame, tabs, steps, keys and dialogs follow the phone's scheme,
// while the pretend programs (the worksheet, the word processor's page, the
// mail window) keep a real program's light look in both, and light looks
// exactly as it did.
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react-native";

import { labOf } from "@/features/labs/computer/catalogue";
import { DialogField, LabDialog } from "@/features/labs/computer/Dialog";
import { EmailLab } from "@/features/labs/computer/email/EmailLab";
import { clFor } from "@/features/labs/computer/palette";
import { SheetsLab } from "@/features/labs/computer/sheets/SheetsLab";
import { SlidesLab } from "@/features/labs/computer/slides/SlidesLab";
import { WordLab } from "@/features/labs/computer/word/WordLab";
import { palettes, SchemeProvider, type Scheme } from "@/lib/theme";

jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: jest.fn() }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const dark = palettes.dark;
const light = palettes.light;
const inScheme = (scheme: Scheme, ui: ReactElement) => render(<SchemeProvider scheme={scheme}>{ui}</SchemeProvider>);
const style = (id: string) => screen.getByTestId(id);

test("the drawing colours are the website's, light and dark", () => {
  expect(clFor("light").case).toBe("#e9edf0");
  expect(clFor("dark").case).toBe("#1b2226");
  expect(clFor("dark").sheet).toBe("#dfe6ea");
  expect(clFor("light").surface).toBe(light.card);
  expect(clFor("dark").surface).toBe(dark.card);
  expect(clFor("dark").primary).toBe(dark.primary);
});

test("in dark, the frame and the sheet's keys are dark and the worksheet stays light", async () => {
  await inScheme("dark", <SheetsLab lab={labOf("sheets")!} />);
  expect(style("tab-learn")).toHaveStyle({ backgroundColor: dark.primary });
  expect(style("tab-practise")).toHaveStyle({ backgroundColor: dark.card });
  expect(style("step-1")).toHaveStyle({ backgroundColor: dark.primary });
  expect(style("sign-=")).toHaveStyle({ backgroundColor: dark.card });
  // A1 starts chosen, so an unchosen cell shows the sheet's own ground.
  expect(style("cell-B2")).toHaveStyle({ backgroundColor: light.card });
});

test("in light, the same parts keep their light values", async () => {
  await inScheme("light", <SheetsLab lab={labOf("sheets")!} />);
  expect(style("tab-learn")).toHaveStyle({ backgroundColor: light.primary });
  expect(style("tab-practise")).toHaveStyle({ backgroundColor: light.card });
  expect(style("sign-=")).toHaveStyle({ backgroundColor: light.card });
  expect(style("cell-B2")).toHaveStyle({ backgroundColor: light.card });
});

test("in dark, the word processor's tools and box are dark and its page white", async () => {
  await inScheme("dark", <WordLab lab={labOf("word")!} />);
  expect(style("word-bold")).toHaveStyle({ backgroundColor: dark.card });
  expect(style("word-input")).toHaveStyle({ backgroundColor: dark.input, color: dark.text });
  expect(style("word-page-view")).toHaveStyle({ backgroundColor: "#ffffff" });
});

test("in dark, the mail window keeps its light look", async () => {
  await inScheme("dark", <EmailLab lab={labOf("email")!} />);
  expect(style("mail-app")).toHaveStyle({ backgroundColor: light.card });
});

test("in dark, the slides program's status follows the theme", async () => {
  await inScheme("dark", <SlidesLab lab={labOf("slides")!} />);
  expect(style("slides-status")).toHaveStyle({ color: dark.subtle });
});

test("a lab's dialog is a dark sheet with a dark field in dark", async () => {
  await inScheme("dark", (
    <LabDialog title="Sort" confirmLabel="Sort" onConfirm={() => {}} onCancel={() => {}} testID="dialog">
      <DialogField label="Range" value="" testID="field" />
    </LabDialog>
  ));
  expect(style("dialog")).toHaveStyle({ backgroundColor: dark.card });
  expect(style("field")).toHaveStyle({ backgroundColor: dark.input, color: dark.text });
});
