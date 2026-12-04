// While a screen reader is on (lib/screenReader.ts), ReadingText draws React
// Native's own Text (components/ReadingText.tsx): the iPhone's selectable
// text view (@bsky.app/react-native-uitextview) has no accessibility, so a
// link inside one lost its "link" role and VoiceOver could neither find nor
// open it (review, 2026-12-04).
// - VoiceOver on: no text view; the link is a link and opens; the block
//   stays selectable as a whole, as before; VoiceOver off: text views again;
// - one native listener however many blocks are drawn, stopped with the
//   last of them.
// A file of its own: the store is one per app, so each test here starts
// from none and ends with its tree unmounted.
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Platform } from "react-native";

import { configure } from "@/api/client";
import { MathText } from "@/components/MathText";
import { ReadingText } from "@/components/ReadingText";
import { openLink } from "@/lib/links";

jest.unmock("@bsky.app/react-native-uitextview");
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/lib/links", () => ({ openLink: jest.fn() }));

beforeEach(() => configure({ origin: "https://app.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} }));
afterEach(() => jest.restoreAllMocks());

const hosts = (type: string) => screen.container.queryAll((n) => n.type === type);
const LESSON = "## Refraction\n\nLight **bends** at a boundary; see [the lab](https://app.danitex.org/learn/labs).\n\n- slower in glass\n\n```\nn = c / v\n```";

test("one screen reader listener however many blocks are drawn, stopped with the last", async () => {
  const remove = jest.fn();
  const listen = jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((() => ({ remove })) as never);
  const ask = jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  const view = await render(<>{Array.from({ length: 20 }, (_, i) => <ReadingText key={i} selectable>Block {i}</ReadingText>)}</>);
  expect(listen).toHaveBeenCalledTimes(1);
  expect(listen).toHaveBeenCalledWith("screenReaderChanged", expect.any(Function));
  expect(ask).toHaveBeenCalledTimes(1);
  await view.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

test("VoiceOver on: paragraphs are React Native's Text, a link a link; off again, text views", async () => {
  expect(Platform.OS).toBe("ios");
  let changed: ((on: boolean) => void) | undefined;
  const remove = jest.fn();
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(((event: string, f: (on: boolean) => void) => {
    if (event === "screenReaderChanged") changed = f;
    return { remove };
  }) as never);
  const view = await render(<MathText text={LESSON} selectable />);
  await act(async () => {});
  expect(hosts("RNUITextView")).toEqual([]);
  const link = screen.getByRole("link", { name: "the lab" });
  await fireEvent.press(link);
  expect(openLink).toHaveBeenCalledWith("https://app.danitex.org/learn/labs");
  // Still selectable as a whole block, as before the text views came in.
  let node = screen.getByText(/Light/);
  while (node.parent && node.parent.type === node.type) node = node.parent;
  expect(node.props.selectable).toBe(true);
  // VoiceOver turned off: the blocks are text views again.
  await act(async () => changed!(false));
  expect(hosts("RNUITextView").length).toBe(4);
  await view.unmount();
  expect(remove).toHaveBeenCalled();
});
