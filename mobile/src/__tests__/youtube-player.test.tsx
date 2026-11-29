// A forum post's YouTube video plays in a web view on the phone. The player
// links out (its title, the channel, "Watch on YouTube", the end screen's
// next videos), and on an iPhone a link that asks for a new window is
// loaded in the same web view when the app does not say otherwise
// (react-native-webview's createWebViewWithConfiguration). Before
// 2026-11-21 nothing did, and the page allowed any https address, so a tap
// on the title turned the small player into the whole of youtube.com, and
// from there any site, inside the app with no address bar. Now the web
// view holds the player page alone and every link opens in the in-app
// browser sheet, as other links in the app do (lib/links.ts).
import { render, screen } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";

import { YouTubePlayer } from "@/features/learn/YouTubePlayer";
import { currentOrigin } from "@/api/client";

jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn().mockResolvedValue({}) }));

const opened = WebBrowser.openBrowserAsync as jest.Mock;

beforeEach(() => opened.mockClear());

test("the player's own page loads; a link the player follows opens in the browser sheet", async () => {
  await render(<YouTubePlayer id="dQw4w9WgXcQ" />);
  const view = screen.getByTestId("web-view");
  const go = view.props.onShouldStartLoadWithRequest as ((r: { url: string; isTopFrame?: boolean }) => boolean) | undefined;
  expect(go).toBeInstanceOf(Function);
  // The page itself, before it has loaded (iOS asks for the base address).
  expect(go!({ url: `${currentOrigin()}/`, isTopFrame: true })).toBe(true);
  expect(go!({ url: "about:blank", isTopFrame: true })).toBe(true);
  // What the YouTube frame loads inside itself stays in it.
  expect(go!({ url: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?playsinline=1", isTopFrame: false })).toBe(true);
  view.props.onLoadEnd();
  // The title tapped: the whole page would become youtube.com.
  expect(go!({ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", isTopFrame: true })).toBe(false);
  expect(opened).toHaveBeenCalledWith("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  // Anything that is not a web address is neither loaded nor opened.
  opened.mockClear();
  expect(go!({ url: "intent://evil#Intent;end", isTopFrame: true })).toBe(false);
  expect(go!({ url: "javascript:alert(1)", isTopFrame: true })).toBe(false);
  expect(opened).not.toHaveBeenCalled();
});

test("a link that asks for a new window opens in the browser sheet, never in the player", async () => {
  await render(<YouTubePlayer id="dQw4w9WgXcQ" />);
  const view = screen.getByTestId("web-view");
  expect(view.props.onOpenWindow).toBeInstanceOf(Function);
  view.props.onOpenWindow({ nativeEvent: { targetUrl: "https://www.youtube.com/channel/UC1" } });
  expect(opened).toHaveBeenCalledWith("https://www.youtube.com/channel/UC1");
  opened.mockClear();
  view.props.onOpenWindow({ nativeEvent: { targetUrl: "file:///etc/hosts" } });
  expect(opened).not.toHaveBeenCalled();
});
