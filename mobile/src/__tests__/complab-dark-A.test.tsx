// Computer basics, safety and the boot lab in dark mode: the lab's frame,
// words and controls take the dark palette, while what stands for a real
// thing keeps its own look (the pretend desktop's screen and menus, the
// workstation scene on its light wall, the BIOS screen).
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { ReactElement } from "react";

import { BasicsLab } from "@/features/labs/computer/basics/BasicsLab";
import { BootLab } from "@/features/labs/computer/boot/BootLab";
import { labOf } from "@/features/labs/computer/catalogue";
import { SafetyLab } from "@/features/labs/computer/safety/SafetyLab";
import { palettes, SchemeProvider } from "@/lib/theme";

jest.setTimeout(60_000);
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: jest.fn() }) } }));
jest.mock("@/features/labs/progress", () => ({ useMyId: () => 7 }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const dark = palettes.dark;
const inDark = (ui: ReactElement) => render(<SchemeProvider scheme="dark">{ui}</SchemeProvider>);
const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;

test("basics: the frame and words are dark, the pretend desktop keeps its own screen", async () => {
  await inDark(<BasicsLab lab={labOf("basics")!} seed={3} />);
  expect(screen.getByTestId("tab-mouse")).toHaveStyle({ backgroundColor: dark.primary });
  expect(screen.getByTestId("tab-keyboard")).toHaveStyle({ backgroundColor: dark.card });
  expect(screen.getByTestId("desk-said")).toHaveStyle({ color: dark.muted });
  // The desktop's wallpaper is the same in either scheme.
  expect(screen.getByTestId("desk")).toHaveStyle({ backgroundColor: "#2f6f8f" });
  // Its context menu is light software: the light card, not the dark one.
  await fireEvent(screen.getByTestId("icon-notes"), "responderGrant", { nativeEvent: { pageX: 0, pageY: 0, timestamp: 0 } });
  // Held past the press-and-hold time: its menu opens.
  await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
  expect(screen.getByLabelText(/^Menu for/)).toHaveStyle({ backgroundColor: palettes.light.card });
});

test("basics: a key's letter reads on the finger colours in dark", async () => {
  await inDark(<BasicsLab lab={labOf("basics")!} seed={3} />);
  await fireEvent.press(screen.getByTestId("tab-typing"));
  // The guide shows first, its keyboard coloured by finger before the home
  // row's: the F key wears the left index finger's pastel, so its letter is
  // in dark ink, not the dark scheme's light text.
  const f = screen.getAllByTestId("key-F")[0]!;
  expect(within(f).getByText("F")).toHaveStyle({ color: dark.paperInk });
});

test("safety: the workstation scene keeps its light wall in a dark-framed box", async () => {
  await inDark(<SafetyLab lab={labOf("safety")!} seed={5} />);
  expect(screen.getByTestId("tab-learn")).toHaveStyle({ backgroundColor: dark.primary });
  expect(styleOf("desk-figure")).toMatchObject({ borderColor: dark.borderStrong });
});

test("boot: the lab's tabs are dark", async () => {
  await inDark(<BootLab lab={labOf("boot")!} seed={2} />);
  expect(screen.getByTestId("tab-sequence")).toHaveStyle({ backgroundColor: dark.primary });
  expect(screen.getByTestId("complab-boot-screen")).toBeTruthy();
});
