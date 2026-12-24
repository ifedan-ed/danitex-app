// "Download danitex Prep" on danitex School's signed-out screens (the owner,
// 2026-11-12): on an iPhone it opens Prep when it is installed and its App
// Store page when it is not; on Android its Play Store page.
import { Linking, Platform } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { PrepLink } from "@/components/SignInParts";

const os = Platform.OS;
// The spy on Linking outlives a test, so its calls are cleared before each.
beforeEach(() => { jest.spyOn(Linking, "openURL").mockReset(); });
afterEach(() => { Platform.OS = os; });

test("on an iPhone with Prep installed it opens Prep", async () => {
  Platform.OS = "ios";
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  await render(<PrepLink />);
  expect(screen.getByText("Practising for WAEC, NECO or JAMB on your own?")).toBeTruthy();
  await fireEvent.press(screen.getByText("Download danitex Prep"));
  await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  expect(open).toHaveBeenCalledWith("danitex-prep://");
});

test("on an iPhone without it, its App Store page", async () => {
  Platform.OS = "ios";
  const open = jest.spyOn(Linking, "openURL").mockImplementation(async (url) => {
    if (url.startsWith("danitex-prep:")) throw new Error("Unable to open URL");
    return true;
  });
  await render(<PrepLink />);
  await fireEvent.press(screen.getByTestId("download-prep"));
  await waitFor(() => expect(open).toHaveBeenLastCalledWith("https://apps.apple.com/app/id6833773891"));
});

test("on Android, its Play Store page", async () => {
  Platform.OS = "android";
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  await render(<PrepLink />);
  await fireEvent.press(screen.getByTestId("download-prep"));
  await waitFor(() => expect(open).toHaveBeenCalledWith("https://play.google.com/store/apps/details?id=org.danitex.prep"));
  expect(open).toHaveBeenCalledTimes(1);
});
