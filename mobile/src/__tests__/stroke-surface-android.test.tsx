// The Android stroke (components/StrokeSurface.tsx): a native pan from the
// first touch, so the page's scroll view never takes a stroke that moves
// straight up or down (EAS's Android emulator, 2026-11-22: the page still
// scrolled 250 px on one run of two with the responder system alone). The
// pan hands the construction sheet the same events the responder did, so a
// line is drawn and the guide told, as on an iPhone.
import { act, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";

import { ConstructionBench } from "@/features/labs/bench/ConstructionBench";
import type { ConstructionLab } from "@/features/labs/bench/construction";
import { asResponderEvent } from "@/components/StrokeSurface";

const lab: ConstructionLab = { width_cm: 16, height_cm: 12, protractor: "measure", labels: ["P", "Q", "R"] };

beforeEach(() => { jest.replaceProperty(Platform, "OS", "android"); });
afterEach(() => { jest.restoreAllMocks(); });

test("a pan's report reads as a touch: where on the surface, where on the page, how many fingers", () => {
  const e = asResponderEvent({ x: 10, y: 20, absoluteX: 110, absoluteY: 420, numberOfPointers: 2 });
  expect(e.nativeEvent).toMatchObject({ locationX: 10, locationY: 20, pageX: 110, pageY: 420 });
  expect(e.nativeEvent.touches).toHaveLength(2);
});

test("on Android the sheet is a native pan, and a stroke straight down draws a line", async () => {
  const onEvent = jest.fn();
  // Under the root the app has (app/_layout.tsx), without which a pan is never recognised.
  await render(<GestureHandlerRootView><ConstructionBench practical={{ lab: { kind: "construction", construction: lab } } as never} lab={lab} table={[]} onRecord={() => undefined} onEvent={onEvent} /></GestureHandlerRootView>);
  // The sheet takes no responder of its own: the pan has the touch.
  expect(screen.getByTestId("sheet").props.onStartShouldSetResponder).toBeUndefined();
  // Laid out 320 points wide, as on a phone.
  await act(() => screen.getByTestId("paper").props.onLayout({ nativeEvent: { layout: { width: 320, height: 240, x: 0, y: 0 } } }));
  const at = (y: number) => ({ x: 100, y, absoluteX: 120, absoluteY: 300 + y, numberOfPointers: 1 });
  await act(() => fireGestureHandler(getByGestureTestId("sheet-pan"), [
    { state: State.BEGAN, ...at(40) },
    { state: State.ACTIVE, ...at(40) },
    { ...at(80) },
    { ...at(140) },
    { state: State.END, ...at(140) },
  ]));
  expect(onEvent).toHaveBeenCalledWith("line");
});
