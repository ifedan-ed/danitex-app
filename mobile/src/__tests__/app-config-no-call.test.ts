// Neither app carries an in-app call any more (mentoring meets outside the
// app, by a meeting link): no call plugins, no WebRTC keys or App Group on
// the iPhone, no call foreground service on Android, and the camera and
// microphone are asked for only for what each app still does with them
// (School: no microphone at all; neither app: Face ID or drawing over
// other apps).
// Both variants are built here from app.config.ts, whatever APP_VARIANT the
// run names; the generated projects (`expo config --type introspect`) say
// the same.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import appConfig from "../../app.config";

const root = join(__dirname, "..", "..");

function configFor(variant: "prep" | "school") {
  const was = process.env.APP_VARIANT;
  process.env.APP_VARIANT = variant;
  try {
    return appConfig({ config: {} } as never);
  } finally {
    process.env.APP_VARIANT = was;
  }
}

// The options an app passes to one plugin in app.config.ts.
function opts(config: ReturnType<typeof configFor>, name: string): Record<string, unknown> {
  return (config.plugins ?? []).find((p) => Array.isArray(p) && p[0] === name)?.[1] as Record<string, unknown>;
}

const callPlugins = ["@livekit/react-native-expo-plugin", "@config-plugins/react-native-webrtc", "./plugins/withCallService", "@bacons/apple-targets", "./plugins/withoutCallModules"];

describe.each(["prep", "school"] as const)("danitex %s", (variant) => {
  const config = configFor(variant);
  const names = (config.plugins ?? []).map((p) => (Array.isArray(p) ? p[0] : p));
  const plist = config.ios?.infoPlist ?? {};

  test("updates come through the App Store and Google Play only: nothing in the build asks for one", () => {
    expect(config.updates).toBeUndefined();
    expect(config.runtimeVersion).toBeUndefined();
    const { dependencies } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(dependencies).not.toHaveProperty("expo-updates");
  });

  test("no call plugins", () => {
    for (const p of callPlugins) expect(names).not.toContain(p);
  });

  test("iPhone: no WebRTC screen-sharing keys, no App Group, no background audio of its own", () => {
    expect(plist).not.toHaveProperty("RTCAppGroupIdentifier");
    expect(plist).not.toHaveProperty("RTCScreenSharingExtension");
    expect(plist).not.toHaveProperty("UIBackgroundModes");
    expect(config.ios?.entitlements?.["com.apple.security.application-groups"]).toBeUndefined();
  });

  test("no background playback from expo-audio (no audio background mode, no media-playback service)", () => {
    const audio = (config.plugins ?? []).find((p) => Array.isArray(p) && p[0] === "expo-audio") as [string, Record<string, unknown>] | undefined;
    expect(audio?.[1]).toMatchObject({ enableBackgroundPlayback: false });
  });

  test("Android: no call foreground service or its permissions", () => {
    const perms = config.android?.permissions ?? [];
    for (const p of ["FOREGROUND_SERVICE_CAMERA", "FOREGROUND_SERVICE_MICROPHONE", "FOREGROUND_SERVICE_MEDIA_PROJECTION"]) {
      expect(perms.join(" ")).not.toContain(p);
    }
  });

  test("the camera and photos say what they are for, and no call", () => {
    const camera = String(plist.NSCameraUsageDescription);
    const photos = String(plist.NSPhotoLibraryUsageDescription);
    expect(camera).toMatch(/^To scan the sign-in code on a computer's screen/);
    for (const s of [camera, photos]) expect(s).not.toMatch(/call|mentoring|video/i);
    // The plugins write the same words the Info.plist has.
    expect(opts(config, "expo-camera").cameraPermission).toBe(camera);
    expect(opts(config, "expo-image-picker")).toMatchObject({ cameraPermission: camera, photosPermission: photos });
  });

  test("no Face ID text: nothing asks for Face ID", () => {
    expect(opts(config, "expo-secure-store")).toEqual({ faceIDPermission: false });
    expect(plist).not.toHaveProperty("NSFaceIDUsageDescription");
  });

  test("Android: no drawing over other apps", () => {
    expect(config.android?.blockedPermissions).toContain("android.permission.SYSTEM_ALERT_WINDOW");
  });
});

test("Prep's camera names each use; School's is as it was", () => {
  expect(configFor("prep").ios?.infoPlist?.NSCameraUsageDescription).toBe("To scan the sign-in code on a computer's screen, and to photograph a question for the tutor, a forum post or a document for a scholarship.");
  expect(configFor("school").ios?.infoPlist?.NSCameraUsageDescription).toBe("To scan the sign-in code on a computer's screen or the barcode on a school library book, and to photograph proof of a fee payment.");
});

test("Prep's microphone is the tutor's, in every plugin that writes it", () => {
  const prep = configFor("prep");
  const microphone = "To ask the tutor a question out loud; it is written into the box for you to send.";
  expect(prep.ios?.infoPlist?.NSMicrophoneUsageDescription).toBe(microphone);
  expect(opts(prep, "expo-audio").microphonePermission).toBe(microphone);
  expect(opts(prep, "expo-image-picker").microphonePermission).toBe(microphone);
});

test("School asks for no microphone: no text on the iPhone, RECORD_AUDIO kept out on Android", () => {
  const school = configFor("school");
  expect(school.ios?.infoPlist).not.toHaveProperty("NSMicrophoneUsageDescription");
  for (const name of ["expo-audio", "expo-camera"]) {
    expect(opts(school, name)).toMatchObject({ microphonePermission: false, recordAudioAndroid: false });
  }
  // expo-image-picker's false is what blocks RECORD_AUDIO for every library.
  expect(opts(school, "expo-image-picker").microphonePermission).toBe(false);
});

test("each app's photo text names its own uses", () => {
  expect(configFor("prep").ios?.infoPlist?.NSPhotoLibraryUsageDescription).toBe("To choose a photo of a question for the tutor, a forum post or a document for a scholarship.");
  expect(configFor("school").ios?.infoPlist?.NSPhotoLibraryUsageDescription).toBe("To send a photo of a fee payment's receipt to your school.");
});

test("the call's native files are gone", () => {
  for (const f of ["plugins/withCallService.js", "plugins/withoutCallModules.js", "react-native.config.js", "targets/broadcast", "patches/@supersami+rn-foreground-service+2.2.5.patch"]) {
    expect(existsSync(join(root, f))).toBe(false);
  }
});
