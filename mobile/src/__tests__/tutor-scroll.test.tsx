// How the tutor's thread scrolls in the apps (useThreadScroll.ts), as on the
// website and in ChatGPT: a sent question goes to the top, the answer is
// written under it without the thread following it, and opening lands on
// the latest exchange. The ScrollView is a stand-in that records what it is
// told; its sizes are reported as React Native reports them.
import { act, renderHook } from "@testing-library/react-native";
import type { LayoutChangeEvent, ScrollView } from "react-native";

import { useThreadScroll } from "@/features/learn/useThreadScroll";

const at = (y: number, height = 0) => ({ nativeEvent: { layout: { x: 0, y, width: 390, height } } }) as LayoutChangeEvent;

async function setup(ready = true) {
  const scrollTo = jest.fn();
  const scrollToEnd = jest.fn();
  const ref = { current: { scrollTo, scrollToEnd } as unknown as ScrollView };
  const hook = await renderHook(({ r }: { r: boolean }) => useThreadScroll(ref, r), { initialProps: { r: ready } });
  return { hook, scrollTo, scrollToEnd };
}

describe("the tutor's thread", () => {
  it("opens on the latest question when the thread reaches that far", async () => {
    const { hook, scrollTo } = await setup();
    await act(() => {
      hook.result.current.onLayout(at(0, 600));
      hook.result.current.onQuestionLayout(at(1400));
      hook.result.current.onContentSizeChange(390, 2400);
    });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 1384, animated: false });
    expect(hook.result.current.spacer).toBe(0);
  });

  it("opens at the very end when the last exchange is shorter than the screen", async () => {
    const { hook, scrollTo } = await setup();
    await act(() => {
      hook.result.current.onLayout(at(0, 600));
      hook.result.current.onQuestionLayout(at(1400));
      hook.result.current.onContentSizeChange(390, 1700);
    });
    expect(scrollTo).toHaveBeenCalledWith({ y: 1100, animated: false });
  });

  it("puts a sent question at the top and leaves the thread alone as the answer grows", async () => {
    const { hook, scrollTo, scrollToEnd } = await setup();
    await act(() => {
      hook.result.current.onLayout(at(0, 600));
      hook.result.current.onQuestionLayout(at(1400));
      hook.result.current.onContentSizeChange(390, 2400);
    });
    scrollTo.mockClear();
    // Sent: the question is drawn at the end of the thread, too low to be
    // scrolled to the top until the spacer makes room under it.
    await act(() => {
      hook.result.current.pin();
      hook.result.current.onQuestionLayout(at(2412));
      hook.result.current.onContentSizeChange(390, 2480);
    });
    expect(scrollTo).not.toHaveBeenCalled();
    // 2396 (the question's place less the gap) + 600 - 2480 = 516.
    expect(hook.result.current.spacer).toBe(516);
    await act(() => hook.result.current.onContentSizeChange(390, 2480 + 516));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 2396, animated: true });
    // The answer streams: the spacer gives way, the thread is not moved.
    await act(() => hook.result.current.onContentSizeChange(390, 2480 + 516 + 200));
    expect(hook.result.current.spacer).toBe(316);
    await act(() => hook.result.current.onContentSizeChange(390, 2996));
    await act(() => hook.result.current.onContentSizeChange(390, 2996 + 900));
    expect(hook.result.current.spacer).toBe(0);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it("waits for the saved thread before landing", async () => {
    const { hook, scrollTo } = await setup(false);
    await act(() => {
      hook.result.current.onLayout(at(0, 600));
      hook.result.current.onQuestionLayout(at(1400));
      hook.result.current.onContentSizeChange(390, 2400);
    });
    expect(scrollTo).not.toHaveBeenCalled();
    await hook.rerender({ r: true });
    expect(scrollTo).toHaveBeenCalledWith({ y: 1384, animated: false });
  });
});
