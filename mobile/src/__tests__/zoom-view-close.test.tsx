// The full-screen picture closes every way a learner reaches for (the owner,
// 2026-11-16: "It's hard to click the x to close this in the app"): the ✕,
// now a 48 pt disc kept below the status bar; a tap on the dark round the
// picture; the phone's Back; and a swipe down. A tap on the picture itself
// keeps it open. The apparatus picture (PracticalParts) uses the same frame.
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ZoomView, fitPicture, isSwipeDown, swipeCloses } from "@/features/learn/ZoomView";
import { ApparatusPicture } from "@/features/prep/PracticalParts";

// An iPhone's notch and home bar, so the test can see the ✕ kept below them.
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const zoom = { uri: "https://example.test/si.png", alt: "A table of the seven SI base quantities" };

function show(onClose: () => void) {
  return render(<SafeAreaProvider initialMetrics={metrics}><ZoomView zoom={zoom} onClose={onClose} /></SafeAreaProvider>);
}

test("the ✕ is a 44 pt or larger target named Close, below the status bar", async () => {
  const onClose = jest.fn();
  await show(onClose);
  const close = screen.getByTestId("zoom-close");
  expect(close.props.accessibilityLabel).toBe("Close");
  expect(close.props.hitSlop).toBeGreaterThan(0);
  const style = StyleSheet.flatten(close.props.style);
  expect(style.width).toBeGreaterThanOrEqual(44);
  expect(style.height).toBeGreaterThanOrEqual(44);
  expect(style.backgroundColor).toBeTruthy();
  // The frame is padded by the notch's inset, so the ✕ row starts below it.
  expect(StyleSheet.flatten(screen.getByTestId("zoom-safe").props.style).paddingTop).toBe(47);
  await fireEvent.press(screen.getByLabelText("Close"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("a tap on the dark closes; a tap on the picture does not", async () => {
  const onClose = jest.fn();
  await show(onClose);
  // The picture claims its touches, so the dark behind never hears them.
  expect(screen.getByTestId("zoom-picture").props.onStartShouldSetResponder()).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("zoom-backdrop"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("the phone's Back closes it", async () => {
  const onClose = jest.fn();
  await show(onClose);
  await act(async () => { screen.getByTestId("zoom-modal").props.onRequestClose(); });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("a swipe down closes it; a sideways slip or a short drag does not", async () => {
  // The rules the frame's PanResponder runs on each move and on release.
  expect(isSwipeDown(2, 40)).toBe(true);
  expect(isSwipeDown(60, 40)).toBe(false); // sideways
  expect(isSwipeDown(0, 6)).toBe(false); // a tap's wobble
  expect(swipeCloses(160, 0.1)).toBe(true); // far enough
  expect(swipeCloses(50, 1.4)).toBe(true); // a quick flick
  expect(swipeCloses(60, 0.2)).toBe(false); // springs back
  // And the frame is listening for it.
  await show(jest.fn());
  expect(screen.getByTestId("zoom-view").props.onMoveShouldSetResponderCapture).toEqual(expect.any(Function));
});

test("the picture is fitted to its own shape, so the dark beside it closes", () => {
  expect(fitPicture({ width: 390, height: 600 }, 2)).toEqual({ width: 390, height: 195 });
  expect(fitPicture({ width: 390, height: 300 }, 0.5)).toEqual({ width: 150, height: 300 });
  expect(fitPicture({ width: 390, height: 600 }, null)).toEqual({ width: 390, height: 600 });
});

test("the apparatus picture opens in the same frame and closes from the dark", async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ApparatusPicture item={{ name: "Pendulum bob", image_key: "a/bob.png", image_alt: "A bob on a thread", labels: [] } as never} />
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByLabelText("A bob on a thread. Open larger"));
  expect(screen.getByTestId("zoom-close")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("zoom-backdrop"));
  expect(screen.queryByTestId("zoom-close")).toBeNull();
});
