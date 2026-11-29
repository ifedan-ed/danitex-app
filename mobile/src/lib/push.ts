// Notices to this phone (docs/push.md): after signing in, the app asks the
// person once whether it may show notices, and registers this phone's push
// token for the account (POST /api/v1/me/push-devices); signing out forgets
// it there (DELETE) so the next person on this phone does not get them. A
// tap on a notice opens what it is about (appRouteFor).
//
// Which token, by platform, each sent by danitex's server straight to the
// platform's own push service with no Expo in between (the owner,
// 2026-11-24: "direct to android, no expo"): an iPhone registers its
// native APNs device token, and says which APNs the token is from, since a
// development build's token is refused by production APNs and the other
// way round; an Android phone registers its FCM registration token, for
// Firebase Cloud Messaging. Both say the provider and the app's id (the
// APNs topic; the Android package), so the server sends each by what the
// row says rather than by the token's shape.
//
// The token registered is kept in the Keychain / Keystore beside the
// sign-in (second review 2026-11-12, M6): held only in memory, it was lost
// when the app was closed, and a sign-out after a restart then deleted
// nothing. The server also drops the token when the sign-in ends by any
// other way (the device list, a password reset; internal/api/push.go), so
// the two do not depend on each other. The app registers again each time
// it starts signed in: the token may have changed.
//
// Android hands out an FCM token only to a build with Firebase in it
// (google-services.json, app.config.ts). A build without it registers
// nothing and says why in the log, rather than pretending.
import * as Application from "expo-application";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { api } from "@/api/client";
import { PLATFORM_HOST, VARIANT } from "./config";
import { appRouteForLink } from "./links";
import { load, remove, save } from "./storage";

/** Where the token this phone registered is kept, with the sign-in. */
const KEPT = "push-token";

type Registration = {
  token: string;
  platform: "ios" | "android";
  provider: "apns" | "fcm";
  app: string;
  environment?: "production" | "development";
};

/** The Android notification channel every notice is shown on. The
 * server names it in each message (internal/push/fcm.go, AndroidChannel),
 * so the two must stay the same; it is made before the token is asked for,
 * since Android 13 asks the person for leave only once an app has a
 * channel. */
export const ANDROID_CHANNEL = "default";

/** Which APNs this build's tokens belong to: the aps-environment of its
 * provisioning profile. An App Store or TestFlight build carries no profile
 * to read (Apple strips it), and such a build only ever gets production
 * tokens, so its release type says it. Anything else unreadable is not
 * guessed at: nothing is registered. */
async function apnsEnvironment(): Promise<"production" | "development" | null> {
  const env = await Application.getIosPushNotificationServiceEnvironmentAsync();
  if (env) return env;
  const release = await Application.getIosApplicationReleaseTypeAsync();
  return release === Application.ApplicationReleaseType.APP_STORE ? "production" : null;
}

/** This phone's registration, or null (said in the log) when it has none. */
async function registration(app: string): Promise<Registration | null> {
  if (Platform.OS === "ios") {
    const environment = await apnsEnvironment();
    if (!environment) {
      console.info("push: this build's APNs environment cannot be read, so no token is registered");
      return null;
    }
    const token = (await Notifications.getDevicePushTokenAsync()).data as string;
    return { token, platform: "ios", provider: "apns", app, environment };
  }
  let token: string;
  try {
    token = (await Notifications.getDevicePushTokenAsync()).data as string;
  } catch (e) {
    // A build made without google-services.json has no Firebase to ask.
    console.info("push: no FCM token (is Firebase in this build?), so none is registered:", String(e));
    return null;
  }
  return { token, platform: "android", provider: "fcm", app };
}

/** Registers this phone for the signed-in account. `ask` is whether the
 * person may be asked to allow notices: after signing in, yes; when the
 * app merely starts, no (they were asked then, and said what they said). */
export async function registerPushDevice(ask = true): Promise<void> {
  // An iPhone simulator has no APNs token to give. An Android emulator with
  // Google Play services does get an FCM token, like a phone (one without
  // them fails at the token and registers nothing, said in the log), so
  // only the simulator is left out.
  if (Platform.OS === "web" || (Platform.OS === "ios" && !Device.isDevice)) return;
  const app = Application.applicationId;
  if (!app) return;
  if (Platform.OS === "android") {
    // DEFAULT importance: a sound and a place in the shade, no pop-over
    // the person did not ask for. They can change it in Android's settings.
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, { name: "Notices", importance: Notifications.AndroidImportance.DEFAULT });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return;
  const reg = await registration(app);
  if (!reg) return;
  await api.post("/api/v1/me/push-devices", reg);
  await save(KEPT, reg.token);
}

/** Signing out: the server forgets this phone's token while the sign-in
 * can still ask it to, and the phone forgets it whatever the answer (a 404
 * means the server had dropped it already; offline, the sign-out that
 * follows ends the sign-in and the token with it once it reaches the
 * server). */
export async function forgetPushDevice(): Promise<void> {
  const token = await load(KEPT);
  if (!token) return;
  try {
    await api.del("/api/v1/me/push-devices", { query: { token } });
  } finally {
    await remove(KEPT);
  }
}

/** A sign-in the server ended (a password reset, the device list): it has
 * dropped the token already, so only the phone's copy is left to forget. */
export function dropKeptPushToken(): Promise<void> {
  return remove(KEPT);
}

/** The app's screen for a notice's `link`, which is the website's path
 * (/results, /assignments, /messages/12, /inbox, /fees…): the same place in
 * the app, or the Inbox when the app has no screen for it. */
export function appRouteFor(link: string | undefined | null): string {
  const path = String(link || "").split(/[?#]/)[0];
  if (VARIANT === "prep") {
    // Prep's screens for the website's paths are the link rules' (lib/links):
    // a notice about a mentoring, a scholarship or a forum thread opens it.
    const to = path.startsWith("/") ? appRouteForLink(path, `https://${PLATFORM_HOST}`, "prep") : null;
    return to?.kind === "app" ? to.route : "/inbox";
  }
  if (path === "/results" || path.startsWith("/results/report")) return "/results";
  if (path.startsWith("/assignments")) return "/assignments";
  if (path.startsWith("/messages")) return "/messages";
  if (path.startsWith("/fees")) return "/fees";
  // The school's mailbox (its "Mailbox full" notice).
  if (path === "/school/mail" || path.startsWith("/school/mail/")) return "/school/mail";
  // An exam opening: the exam itself, sat in the app, or the list.
  const exam = path.match(/^\/exams\/(\d+)(\/result)?\/?$/);
  if (exam) return `/school/exam/${exam[1]}${exam[2] ?? ""}`;
  if (path.startsWith("/exams")) return "/school/exams";
  if (path === "/" || path.startsWith("/notices") || path.startsWith("/announcements")) return "/notices";
  return "/inbox";
}
