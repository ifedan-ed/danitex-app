// Bars at the foot of a screen sit above the phone's gesture bar or its
// three buttons (lib/bottomRoom): found on an Android 15 emulator, where an
// exam's Next and a mark sheet's keypad sat under the gesture bar.
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { bottomRoom } from "@/lib/bottomRoom";
import { PaperBar } from "@/features/sitting/parts";

const at = (bottom: number) => ({ frame: { x: 0, y: 0, width: 412, height: 915 }, insets: { top: 24, left: 0, right: 0, bottom } });

test("the room is the inset, or the bar's own padding where there is none", () => {
  expect(bottomRoom(0, 12)).toBe(12);
  expect(bottomRoom(48, 12)).toBe(48);
  expect(bottomRoom(16, 24)).toBe(24);
});

test.each([[0, 12], [24, 24], [48, 48]])("an exam's bar with a %ipx inset pads %ipx at the bottom", async (inset, want) => {
  await render(
    <SafeAreaProvider initialMetrics={at(inset)}>
      <PaperBar first={false} last={false} onPrevious={() => {}} onNext={() => {}} onSubmit={() => {}} testIDPrefix="exam" />
    </SafeAreaProvider>,
  );
  expect(StyleSheet.flatten(screen.getByTestId("exam-bar").props.style).paddingBottom).toBe(want);
  expect(screen.getByTestId("exam-next")).toBeTruthy();
});
