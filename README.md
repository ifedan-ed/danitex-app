# danitex phone apps

The source of the danitex Prep and danitex School phone apps for iPhone and
Android, built with Expo and React Native.

- danitex Prep: WAEC, NECO and JAMB practice, lessons and a tutor.
- danitex School: a school's results, scores, fees and notices for its
  students, parents and staff.

Both apps are one Expo project in `mobile/`. `APP_VARIANT` chooses which app
is built or started. A few modules under `web/src/` are shared with the
danitex website and read from there.

## Running

```sh
cd mobile
npm ci
APP_VARIANT=prep npx expo run:ios      # or school; or run:android
```

[mobile/README.md](mobile/README.md) says more: the layout, the server the
apps talk to, and the checks that work in this copy.

## Store builds

The workflow "Phone apps" (`.github/workflows/phone-apps.yml`) builds an app
for iPhone, Android or both, signs it with the store keys kept in the
repository's secrets and uploads it to TestFlight or a Google Play track. It
runs only when started by hand. The steps are in `mobile/fastlane/Fastfile`.
Each uploaded build is recorded as a release of this repository.

This repository is a copy made from danitex's own repository, where the
apps are developed. Changes are not taken here. All rights reserved:
[LICENSE](LICENSE).
