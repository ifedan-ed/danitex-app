// An exam's link from an email or a message opens danitex School
// (lib/incoming.ts): held until somebody is signed in, then opened as the
// exam's screen when it is on the school signed in to.
import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";

import { configure } from "@/api/client";
import { holdLink, systemPath, takeLink } from "@/lib/incoming";
import { appRouteForLink, openLink } from "@/lib/links";

afterEach(() => { takeLink(); });

test("a web link is held, and the router starts at the app's start or stays put", () => {
  expect(systemPath("https://kings.danitex.org/exams/12", true)).toBe("/");
  expect(takeLink()).toBe("https://kings.danitex.org/exams/12");
  expect(takeLink()).toBeNull();
  expect(systemPath("https://kings.danitex.org/exams/13", false)).toBeNull();
  expect(takeLink()).toBe("https://kings.danitex.org/exams/13");
});

test("the app's own scheme goes on as it is, and holds nothing", () => {
  expect(systemPath("/school/exam/4", true)).toBe("/school/exam/4");
  expect(takeLink()).toBeNull();
});

test("a newer link replaces one not opened yet", () => {
  holdLink("https://kings.danitex.org/exams/1");
  holdLink("https://kings.danitex.org/exams/2");
  expect(takeLink()).toBe("https://kings.danitex.org/exams/2");
});

test("held exam links open the exam's screen on the school signed in to, another school's in the browser", () => {
  expect(appRouteForLink("https://kings.danitex.org/exams/12", "https://kings.danitex.org", "school")).toEqual({ kind: "app", route: "/school/exam/12" });
  expect(appRouteForLink("https://queens.danitex.org/exams/12", "https://kings.danitex.org", "school"))
    .toEqual({ kind: "web", url: "https://queens.danitex.org/exams/12" });
});

// Sign-in QR codes read by the phone's own camera (docs/mobile-apps.md,
// "Links into the app"): the same hold-then-open as an exam's link, landing
// on the approve screen for the address signed in to.
const ID = "abcdefghijklmnop1234";

test("a platform QR code from the camera opens Prep's approve screen once signed in", () => {
  expect(systemPath(`https://app.danitex.org/qr/${ID}`, true, "prep")).toBe("/");
  const held = takeLink()!;
  expect(appRouteForLink(held, "https://app.danitex.org", "prep")).toEqual({ kind: "app", route: `/approve-signin?qr=${ID}` });
});

test("a school's QR code opens School's approve screen on that school, another school's in the browser", () => {
  expect(systemPath(`https://kings.danitex.org/qr/${ID}`, false, "school")).toBeNull();
  const held = takeLink()!;
  expect(appRouteForLink(held, "https://kings.danitex.org", "school")).toEqual({ kind: "app", route: `/approve-signin?qr=${ID}` });
  expect(appRouteForLink(`https://queens.danitex.org/qr/${ID}`, "https://kings.danitex.org", "school"))
    .toEqual({ kind: "web", url: `https://queens.danitex.org/qr/${ID}` });
});

test("School hands a platform QR code on to Prep, with the website if Prep is not there", () => {
  expect(appRouteForLink(`https://app.danitex.org/qr/${ID}`, "https://kings.danitex.org", "school"))
    .toEqual({ kind: "handoff", url: `danitex-prep://qr/${ID}`, fallback: `https://app.danitex.org/qr/${ID}` });
  // Prep never hands off: a school's code in Prep is the website's.
  expect(appRouteForLink(`https://kings.danitex.org/qr/${ID}`, "https://app.danitex.org", "prep"))
    .toEqual({ kind: "web", url: `https://kings.danitex.org/qr/${ID}` });
});

test("Prep holds a handed-on code as the platform's web link; anything else on its scheme goes on as it is", () => {
  expect(systemPath(`danitex-prep://qr/${ID}`, true, "prep")).toBe("/");
  expect(takeLink()).toBe(`https://app.danitex.org/qr/${ID}`);
  expect(systemPath(`danitex-prep://qr/${ID}/`, false, "prep")).toBeNull();
  expect(takeLink()).toBe(`https://app.danitex.org/qr/${ID}`);
  // Too short to be a code: not held.
  expect(systemPath("danitex-prep://qr/short", true, "prep")).toBe("danitex-prep://qr/short");
  expect(takeLink()).toBeNull();
  // School has nothing to take on Prep's scheme.
  expect(systemPath(`danitex-prep://qr/${ID}`, true, "school")).toBe(`danitex-prep://qr/${ID}`);
  expect(takeLink()).toBeNull();
});

describe("openLink's hand-off", () => {
  let openURL: jest.SpyInstance;
  let browser: jest.SpyInstance;
  beforeEach(() => {
    configure({ origin: "https://kings.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} });
    openURL = jest.spyOn(Linking, "openURL");
    browser = jest.spyOn(WebBrowser, "openBrowserAsync").mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
  });
  afterEach(() => { openURL.mockRestore(); browser.mockRestore(); });
  const settle = () => new Promise((r) => setImmediate(r));

  test("opens Prep when it is on the phone", async () => {
    openURL.mockResolvedValue(true);
    openLink(`https://app.danitex.org/qr/${ID}`, "school");
    await settle();
    expect(openURL).toHaveBeenCalledWith(`danitex-prep://qr/${ID}`);
    expect(browser).not.toHaveBeenCalled();
  });

  test("opens the website when Prep is not", async () => {
    openURL.mockRejectedValue(new Error("Unable to open URL"));
    openLink(`https://app.danitex.org/qr/${ID}`, "school");
    await settle();
    expect(openURL).toHaveBeenCalledWith(`danitex-prep://qr/${ID}`);
    expect(browser).toHaveBeenCalledWith(`https://app.danitex.org/qr/${ID}`);
  });
});
