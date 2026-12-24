// This phone's push token through a sign-out (lib/push.ts; second review
// 2026-11-12, M6). The token used to be held only in memory: after the app
// was closed and opened again a sign-out deleted nothing on the server, and
// the phone went on getting the last person's notices. And which token: an
// iPhone's own APNs token, sent to Apple directly; an Android phone's own
// FCM token, sent to Google directly. Never an Expo token.
import { configure } from "@/api/client";
import { dropKeptPushToken, forgetPushDevice, registerPushDevice } from "@/lib/push";
import { load } from "@/lib/storage";
import { Platform } from "react-native";
// The mock the push module was loaded with (one test reloads the modules,
// after which require() would hand back a fresh, unused copy).
import * as N from "expo-notifications";

let mockIsDevice = true;
jest.mock("expo-device", () => ({ get isDevice() { return mockIsDevice; } }));
let mockGranted = true;
const mockAsked = jest.fn();
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: jest.fn(async () => ({ status: mockGranted ? "granted" : "undetermined" })),
  requestPermissionsAsync: jest.fn(async () => { mockAsked(); return { status: "denied" }; }),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[this-phone-0001]" })),
  getDevicePushTokenAsync: jest.fn(async () => {
    if (mockNoFirebase) throw new Error("Default FirebaseApp is not initialized in this process org.danitex.prep");
    return jest.requireActual<typeof import("react-native")>("react-native").Platform.OS === "ios" ? { type: "ios", data: mockApnsToken } : { type: "android", data: mockFcmToken };
  }),
  setNotificationChannelAsync: jest.fn(async () => {}),
  AndroidImportance: { DEFAULT: 3 },
}));
const mockApnsToken = "ab".repeat(32);
const mockFcmToken = "dGhpcy1waG9uZQ:APA91bH" + "x".repeat(140);
// A build made without google-services.json: Firebase is not there to ask.
let mockNoFirebase = false;
// What the build's provisioning profile says (null: none to read, as in an
// App Store or TestFlight build), and the build's release type.
let mockEnv: "production" | "development" | null = "development";
let mockRelease = 3;
jest.mock("expo-application", () => ({
  applicationId: "org.danitex.prep",
  getIosPushNotificationServiceEnvironmentAsync: jest.fn(async () => mockEnv),
  getIosApplicationReleaseTypeAsync: jest.fn(async () => mockRelease),
  ApplicationReleaseType: { UNKNOWN: 0, SIMULATOR: 1, ENTERPRISE: 2, DEVELOPMENT: 3, AD_HOC: 4, APP_STORE: 5 },
}));
jest.mock("@/lib/config", () => ({ PLATFORM_HOST: "app.danitex.org", VARIANT: "prep" }));
jest.mock("@/lib/links", () => ({ appRouteForLink: () => null }));

type Sent = { method: string; url: string; body?: unknown };
let sent: Sent[];
let deleteStatus = 204;

function onPlatform(os: "ios" | "android") {
  Object.defineProperty(Platform, "OS", { get: () => os, configurable: true });
}

beforeEach(async () => {
  onPlatform("android");
  mockEnv = "development";
  mockRelease = 3;
  sent = [];
  deleteStatus = 204;
  mockGranted = true;
  mockAsked.mockClear();
  mockNoFirebase = false;
  mockIsDevice = true;
  jest.mocked(N.getExpoPushTokenAsync).mockClear();
  jest.mocked(N.setNotificationChannelAsync).mockClear();
  await dropKeptPushToken();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    sent.push({ method, url: String(url), ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    const status = method === "DELETE" ? deleteStatus : 204;
    const body = status >= 400 ? { status, detail: "This phone does not receive this account's notices" } : null;
    return { status, ok: status < 300, json: async () => body, text: async () => (body ? JSON.stringify(body) : ""), headers: { get: () => null } } as unknown as Response;
  }) as typeof fetch;
});

test("the token registered is kept, and a sign-out after a restart still deletes it", async () => {
  await registerPushDevice();
  expect(sent).toEqual([{ method: "POST", url: "https://app.danitex.org/api/v1/me/push-devices", body: { token: mockFcmToken, platform: "android", provider: "fcm", app: "org.danitex.prep" } }]);
  expect(await load("push-token")).toBe(mockFcmToken);

  // The app is closed and opened: nothing is in memory, only what was kept.
  jest.resetModules();
  const again = jest.requireActual<typeof import("@/lib/push")>("@/lib/push");
  jest.requireActual<typeof import("@/api/client")>("@/api/client").configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  sent = [];
  await again.forgetPushDevice();
  expect(sent).toEqual([{ method: "DELETE", url: `https://app.danitex.org/api/v1/me/push-devices?token=${encodeURIComponent(mockFcmToken)}` }]);
  expect(await load("push-token")).toBeNull();
  // Nothing kept: nothing asked.
  sent = [];
  await again.forgetPushDevice();
  expect(sent).toEqual([]);
});

test("the phone forgets the token even when the server had dropped it already", async () => {
  await registerPushDevice();
  deleteStatus = 404;
  await expect(forgetPushDevice()).rejects.toThrow(/does not receive/);
  expect(await load("push-token")).toBeNull();
});

test("starting signed in registers again without asking for leave a second time", async () => {
  mockGranted = false;
  await registerPushDevice(false);
  expect(mockAsked).not.toHaveBeenCalled();
  expect(sent).toEqual([]);
  // After signing in the person is asked; having said no, nothing is registered.
  await registerPushDevice();
  expect(mockAsked).toHaveBeenCalledTimes(1);
  expect(sent).toEqual([]);
});

test("an iPhone registers its own APNs token, for Apple directly, with its environment", async () => {
  onPlatform("ios");
  await registerPushDevice();
  expect(sent).toEqual([{ method: "POST", url: "https://app.danitex.org/api/v1/me/push-devices", body: { token: mockApnsToken, platform: "ios", provider: "apns", app: "org.danitex.prep", environment: "development" } }]);
  // Never an Expo token on an iPhone.
  expect(N.getExpoPushTokenAsync).not.toHaveBeenCalled();
  expect(await load("push-token")).toBe(mockApnsToken);
  sent = [];
  await forgetPushDevice();
  expect(sent).toEqual([{ method: "DELETE", url: `https://app.danitex.org/api/v1/me/push-devices?token=${mockApnsToken}` }]);
});

test("an App Store build has no profile to read and is production; anything else unreadable registers nothing", async () => {
  onPlatform("ios");
  mockEnv = null;
  mockRelease = 5;
  await registerPushDevice();
  expect((sent[0]?.body as { environment?: string } | undefined)?.environment).toBe("production");
  sent = [];
  mockRelease = 0;
  await registerPushDevice();
  expect(sent).toEqual([]);
});

test("an Android phone registers its own FCM token, for Google directly, on the channel the server names", async () => {
  await registerPushDevice();
  const channel = jest.mocked(N.setNotificationChannelAsync), token = jest.mocked(N.getDevicePushTokenAsync);
  // The channel comes first: Android 13 asks for leave only once there is one.
  expect(channel).toHaveBeenCalledWith("default", { name: "Notices", importance: 3 });
  expect(channel.mock.invocationCallOrder[0]).toBeLessThan(token.mock.invocationCallOrder.at(-1)!);
  expect(sent).toEqual([{ method: "POST", url: "https://app.danitex.org/api/v1/me/push-devices", body: { token: mockFcmToken, platform: "android", provider: "fcm", app: "org.danitex.prep" } }]);
  // Never Expo's push token, on either platform.
  expect(N.getExpoPushTokenAsync).not.toHaveBeenCalled();
});

test("an Android build without Firebase registers nothing, and keeps nothing", async () => {
  mockNoFirebase = true;
  const info = jest.spyOn(console, "info").mockImplementation(() => {});
  await registerPushDevice();
  expect(sent).toEqual([]);
  expect(await load("push-token")).toBeNull();
  expect(info).toHaveBeenCalledWith(expect.stringContaining("no FCM token"), expect.any(String));
  info.mockRestore();
});

test("an Android emulator with Google Play services registers like a phone; an iPhone simulator does not", async () => {
  mockIsDevice = false;
  await registerPushDevice();
  expect((sent[0]?.body as { provider?: string } | undefined)?.provider).toBe("fcm");
  sent = [];
  await dropKeptPushToken();
  onPlatform("ios");
  await registerPushDevice();
  expect(sent).toEqual([]);
});
