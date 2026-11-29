// The pull-to-refresh wheel shows only for a pull the person made, never for
// a screen reloading by itself (Screen.tsx, usePullRefresh): on iPhone a
// wheel switched on without a pull stuck at the top of the page.
import { act, renderHook } from "@testing-library/react-native";

import { usePullRefresh } from "@/components/Screen";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), replace: jest.fn(), canGoBack: () => false } }));

const hook = (reload: () => void, busy: boolean) =>
  renderHook(({ b }: { b: boolean }) => usePullRefresh(b, reload), { initialProps: { b: busy } });

describe("usePullRefresh", () => {
  it("keeps the wheel off while the screen reloads by itself", async () => {
    const { result, rerender } = await hook(jest.fn(), true);
    expect(result.current.refreshing).toBe(false);
    await rerender({ b: false });
    expect(result.current.refreshing).toBe(false);
  });

  it("shows the wheel from a pull until that reload ends, then not for the next background one", async () => {
    const reload = jest.fn();
    const { result, rerender } = await hook(reload, false);
    await act(async () => result.current.onRefresh());
    expect(reload).toHaveBeenCalledTimes(1);
    await rerender({ b: true });
    expect(result.current.refreshing).toBe(true);
    await rerender({ b: false });
    expect(result.current.refreshing).toBe(false);
    await rerender({ b: true });
    expect(result.current.refreshing).toBe(false);
  });
});
