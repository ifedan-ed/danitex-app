// One Expo project, two apps (docs/mobile-apps.md): danitex Prep, for
// learners on danitex's own address, and danitex School, for a school's
// students, parents and staff on the school's own address. APP_VARIANT
// picks which one is built or started (`npm run prep`, `npm run school`,
// and each EAS profile in eas.json sets it). There is no default: a build
// that does not say which app it is would be the wrong app half the time,
// so it stops here instead.
//
// Everything that differs between the two lives in VARIANTS below; the
// code reads `extra.variant` (src/lib/config.ts) and never the bundle id.
import type { ConfigContext, ExpoConfig } from "expo/config";

type Variant = "prep" | "school";

// projectId: the EAS project of each app on the danvicss-team account (made 2026-11-12).
// The domain every school's address is under (kings.danitex.org), and the
// platform's own address, where danitex Prep signs in.
const BASE_DOMAIN = "danitex.org";
const PLATFORM_HOST = "app.danitex.org";
// The store version of the last builds that ask Expo for updates (Prep and
// School 1.1.0); every build from 1.1.1 on asks danitex's own server.
const EXPO_LINE_VERSION = "1.1.0";


const VARIANTS: Record<Variant, { name: string; slug: string; id: string; scheme: string; colour: string; tagline: string; projectId: string }> = {
  prep: {
    name: "danitex Prep",
    slug: "danitex-prep",
    id: "org.danitex.prep",
    scheme: "danitex-prep",
    colour: "#1f6b4f",
    tagline: "WAEC, NECO and JAMB practice, lessons and a tutor",
    projectId: "4860b1dc-4819-4685-82f9-7a81a8caa963",
  },
  school: {
    name: "danitex School",
    slug: "danitex-school",
    id: "org.danitex.school",
    scheme: "danitex-school",
    colour: "#123d2e",
    tagline: "Your school: results, scores, fees and notices",
    projectId: "0f1149f4-f152-4b62-a6cc-6ed0086a8abf",
  },
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = process.env.APP_VARIANT as Variant | undefined;
  if (variant !== "prep" && variant !== "school") {
    throw new Error("APP_VARIANT must be prep or school (npm run prep / npm run school, or an eas.json profile)");
  }
  const v = VARIANTS[variant];
  // What the phone says when it asks for the camera and the microphone:
  // one sentence each, naming every use, and the same wherever a plugin
  // writes it (the last plugin to write Info.plist would otherwise win).
  // Prep's camera: the sign-in QR code (approve-signin.tsx), a photo of a
  // question for the tutor (useTutorPicture.ts), of a forum post
  // (ForumComposer.tsx) and of a scholarship application's document
  // (scholarships/Application.tsx). The microphone, in both: asking the
  // tutor out loud (useVoice.ts).
  const camera = variant === "prep"
    ? "To scan the sign-in code on a computer's screen, and to photograph a question for the tutor, a forum post or a document for a scholarship."
    : "To scan the sign-in code on a computer's screen, and to photograph proof of a fee payment.";
  // The photo library, for the same pictures chosen from the phone's photos
  // instead of taken: Prep's tutor, forum and scholarship pictures; School's
  // proof of a fee payment (features/school/files.ts).
  const photos = variant === "prep"
    ? "To choose a photo of a question for the tutor, a forum post or a document for a scholarship."
    : "To send a photo of a fee payment's receipt to your school.";
  // School has no tutor and nothing in it records sound (useVoice.ts is
  // Prep's tutor alone), so it asks for no microphone at all: false takes
  // NSMicrophoneUsageDescription out of Info.plist and RECORD_AUDIO out of
  // the Android manifest, for each plugin that would add them (expo-audio,
  // expo-camera, expo-image-picker). A permission with no use is a common
  // store rejection (docs/play-store.md, section 4).
  const microphone: string | false = variant === "prep"
    ? "To ask the tutor a question out loud; it is written into the box for you to send."
    : false;
  const noMicrophone = { microphonePermission: false, recordAudioAndroid: false } as const;
  return {
    ...config,
    name: v.name,
    slug: v.slug,
    // The store version (App Store and Google Play). The build numbers are
    // not here: eas.json's appVersionSource "remote" keeps them on EAS, and
    // each production build raises them (autoIncrement).
    // The old builds' store version under EXPO_UPDATES_LINE (below): the
    // version counts in the fingerprint, so their runtime needs theirs.
    version: process.env.EXPO_UPDATES_LINE === "1" ? EXPO_LINE_VERSION : "1.1.1",
    orientation: "portrait",
    icon: `./assets/${variant}/icon.png`,
    // Light or dark as the phone is set (lib/theme.ts); expo-system-ui
    // carries this to Android.
    userInterfaceStyle: "automatic",
    scheme: v.scheme,
    backgroundColor: "#f3f6f4",
    owner: "danvicss-team",
    ios: {
      supportsTablet: true,
      bundleIdentifier: v.id,
      // Passkeys: the phone trusts this app with danitex.org's passkeys
      // (SIGNIN_PASSKEY_DOMAIN) once danitex.org serves
      // /.well-known/apple-app-site-association naming it
      // (site/danitex.org/.well-known; docs/mobile-apps.md "Passkeys").
      // Links into the app (docs/mobile-apps.md, "Links into the app"): a
      // danitex link read by the phone's own camera or tapped in an email or
      // a message opens the app instead of the browser, once the
      // apple-app-site-association files list the app for its paths.
      // danitex Prep claims only the platform's address (app.danitex.org),
      // where it signs in: a computer's sign-in QR code there (/qr/<id>).
      // danitex School claims every school's address, by the wildcard (read
      // from danitex.org's file): an exam's link (/exams/<id>) and the
      // school's sign-in QR code (/qr/<id>). The wildcard covers
      // app.danitex.org too, and no entitlement can leave one name out, so a
      // phone with both apps may hand a platform QR code to School; School
      // passes it on to Prep (lib/links.ts, "handoff").
      associatedDomains: variant === "school"
        ? ["webcredentials:danitex.org", `applinks:*.${BASE_DOMAIN}`]
        : ["webcredentials:danitex.org", `applinks:${PLATFORM_HOST}`],
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSCameraUsageDescription: camera,
        ...(microphone ? { NSMicrophoneUsageDescription: microphone } : {}),
        NSPhotoLibraryUsageDescription: photos,
      },
    },
    android: {
      package: v.id,
      // Nothing of the app's goes into Android's backups (Google Drive, or
      // `adb backup` from a computer the phone is plugged into): what the
      // app keeps is a person's cached results, unsent marks, question
      // packs and exam answers, which are wiped on sign-out and must not
      // come back on another phone or a restored one. The sign-in itself is
      // in the Keystore, which is never backed up.
      allowBackup: false,
      // Expo's template asks to draw over other apps (SYSTEM_ALERT_WINDOW),
      // which only React Native's development menu ever uses: taken out of
      // the store builds' manifest, one permission fewer to explain.
      blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW"],
      // The same links on Android, the same hosts and paths as the iPhone's
      // (above). autoVerify checks https://<host>/.well-known/assetlinks.json
      // (a wildcard host at its parent, danitex.org) for the app's signing
      // certificate; until it lists it, Android asks which app opens them.
      intentFilters: [{
        action: "VIEW",
        autoVerify: true,
        data: variant === "school"
          ? [{ scheme: "https", host: `*.${BASE_DOMAIN}`, pathPrefix: "/exams/" }, { scheme: "https", host: `*.${BASE_DOMAIN}`, pathPrefix: "/qr/" }]
          : [{ scheme: "https", host: PLATFORM_HOST, pathPrefix: "/qr/" }],
        category: ["BROWSABLE", "DEFAULT"],
      }],
      predictiveBackGestureEnabled: false,
      // Firebase (FCM), which Android needs to hand the app a push token:
      // google-services.json comes from the EAS file environment variable
      // GOOGLE_SERVICES_JSON and is never committed. Each EAS project has
      // its own variable (both have one); a project without it would build
      // without Firebase, and its Android phones would get no notices.
      ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
      adaptiveIcon: {
        backgroundColor: v.colour,
        foregroundImage: `./assets/${variant}/android-icon-foreground.png`,
        backgroundImage: `./assets/${variant}/android-icon-background.png`,
        monochromeImage: `./assets/${variant}/android-icon-monochrome.png`,
      },
    },
    web: { favicon: `./assets/${variant}/favicon.png`, bundler: "metro", output: "single" },
    plugins: [
      "expo-router",
      // No Face ID: the sign-in is kept in the keychain without a biometric
      // lock (nothing calls requireAuthentication), so false leaves out the
      // plugin's default NSFaceIDUsageDescription. Passkeys ask through the
      // system's own sheet and need no usage string.
      ["expo-secure-store", { faceIDPermission: false }],
      "expo-web-browser",
      "expo-image",
      "expo-video",
      "expo-sharing",
      "@react-native-community/datetimepicker",
      // Nothing plays on behind other apps (the book's narration and the
      // tutor's clips pause, as expo-audio's players do without
      // shouldPlayInBackground), so no background playback: expo-audio's
      // default would add iOS's audio background mode and an Android
      // media-playback foreground service that the stores ask apps to
      // justify, and that only the mentoring call ever needed (gone 2026-11-25).
      ["expo-audio", microphone ? { microphonePermission: microphone, enableBackgroundPlayback: false } : { ...noMicrophone, enableBackgroundPlayback: false }],
      ["expo-camera", microphone ? { cameraPermission: camera } : { cameraPermission: camera, ...noMicrophone }],
      // expo-image-picker's plugin runs even when not listed and then adds
      // RECORD_AUDIO and its own default texts; listed, it writes this app's
      // texts, and for School keeps the microphone out (its false also
      // blocks RECORD_AUDIO for any other library).
      ["expo-image-picker", { cameraPermission: camera, photosPermission: photos, microphonePermission: microphone }],
      ["expo-notifications", { color: v.colour }],
      ["expo-splash-screen", { backgroundColor: v.colour, image: "./assets/splash-icon.png", imageWidth: 160 }],
    ],
    experiments: { typedRoutes: true },
    extra: {
      router: {},
      variant,
      tagline: v.tagline,
      // Where the apps find danitex: the platform's app address (Prep signs
      // in there) and the domain every school's address is under. The
      // `{host}` pattern turns an address into an origin; only a local
      // screenshot build changes it (DANITEX_ORIGIN, e.g.
      // "http://{host}:8790" against a throwaway API), never a store build.
      platformHost: PLATFORM_HOST,
      baseDomain: BASE_DOMAIN,
      // danitex Prep's own scheme: danitex School hands a platform sign-in
      // QR code on to Prep by it (lib/links.ts, "handoff").
      prepScheme: VARIANTS.prep.scheme,
      origin: process.env.DANITEX_ORIGIN || "https://{host}",
      eas: { projectId: v.projectId },
    },
    // Over-the-air updates from danitex's own server (the API's
    // internal/appupdates, since 2026-12-01; no longer Expo's), for builds
    // whose fingerprint matches, on the channel the build carries (the
    // fastlane lane writes it: <app>-production, <app>-preview). Every
    // update is signed with danitex's key, and the app refuses one whose
    // signature does not check against this certificate
    // (docs/mobile-apps.md, "Over-the-air updates"). Both apps share the
    // one server, key and certificate; channels keep them apart.
    //
    // EXPO_UPDATES_LINE=1 gives back the config the store builds up to
    // 1.1.0 were made with (Expo's server, no certificate), and with it
    // their fingerprint: only for publishing to those builds through
    // `eas update` (scripts/safe-update.mjs, release-apps.sh step 1b)
    // until they are replaced. Never set for a build.
    updates: process.env.EXPO_UPDATES_LINE === "1"
      ? { url: `https://u.expo.dev/${v.projectId}` }
      : {
          url: `https://${PLATFORM_HOST}/api/v1/app-updates/manifest`,
          codeSigningCertificate: "./certs/certificate.pem",
          codeSigningMetadata: { keyid: "main", alg: "rsa-v1_5-sha256" },
        },
    runtimeVersion: { policy: "fingerprint" },
  };
};
