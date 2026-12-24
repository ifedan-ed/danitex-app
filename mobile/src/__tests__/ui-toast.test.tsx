// The toast host: a toast asked for after the host has gone (a request
// answered after signing out, or after a test has ended) leaves no timer
// behind; one left behind fired after its test run was torn down and failed
// a later suite (learn-listen) in the same worker.
import { useEffect } from "react";
import { Animated } from "react-native";
import { act, render, screen } from "@testing-library/react-native";

import { ToastHost, useToast } from "@/components/ui";

let late: ((m: string) => void) | null = null;
function Keeps() {
  const toast = useToast();
  useEffect(() => { late = toast; }, [toast]);
  return null;
}

test("a toast shows while the host is there, and one asked for after it has gone sets no timer", async () => {
  const view = await render(<ToastHost><Keeps /></ToastHost>);
  await act(async () => { late!("Saved"); });
  expect(await screen.findByText("Saved")).toBeTruthy();
  await view.unmount();
  const spy = jest.spyOn(globalThis, "setTimeout");
  late!("Too late");
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});

test("the end of an old fade cannot dismiss the next message", async () => {
  jest.useFakeTimers();
  const fades: ((result: { finished: boolean }) => void)[] = [];
  const stop = jest.fn();
  const timing = jest.spyOn(Animated, "timing").mockImplementation((_, options) => ({
    start(callback) { if (options.toValue === 0 && callback) fades.push(callback); },
    stop, reset: jest.fn(),
  }));
  try {
    const view = await render(<ToastHost><Keeps /></ToastHost>);
    await act(async () => { late!("Saving"); });
    await act(async () => { jest.advanceTimersByTime(2800); });
    expect(fades).toHaveLength(1);
    await act(async () => { late!("Saved"); });
    await act(async () => { fades[0]({ finished: false }); });
    expect(screen.getByText("Saved")).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(2800); });
    expect(fades).toHaveLength(2);
    await act(async () => { fades[1]({ finished: true }); });
    expect(screen.queryByText("Saved")).toBeNull();
    await act(async () => { late!("One more"); });
    await view.unmount();
    expect(stop).toHaveBeenCalled();
    const count = timing.mock.calls.length;
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(timing).toHaveBeenCalledTimes(count);
  } finally {
    timing.mockRestore();
    jest.useRealTimers();
  }
});
