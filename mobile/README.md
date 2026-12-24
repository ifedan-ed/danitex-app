# danitex Prep and danitex School

Two apps for iPhone and Android from one Expo (SDK 57) and React Native
project in TypeScript. `APP_VARIANT` (`prep` or `school`) says which one is
built or started; `app.config.ts` holds what differs.

- **danitex Prep**, for learners: WAEC, NECO and JAMB practice, mock exams,
  practicals and virtual labs, lessons and videos, a library, a tutor,
  forums and scholarships.
  [App Store](https://apps.apple.com/app/id6833773891),
  [Google Play](https://play.google.com/store/apps/details?id=org.danitex.prep)
- **danitex School**, for a school's students, parents and staff: results,
  scores, exams, assignments, registers, fees, messages and notices.
  [App Store](https://apps.apple.com/app/id6833773999),
  [Google Play](https://play.google.com/store/apps/details?id=org.danitex.school)

## Layout

| | |
|---|---|
| `src/app/` | the screens (Expo Router) |
| `src/features/` | each part's logic and views: `prep`, `learn`, `labs`, `school` and others |
| `src/components/`, `src/lib/`, `src/api/` | shared pieces, and the API client with its types |
| `src/__tests__/` | unit tests |
| `modules/rich-text/` | the app's own native code: [selectable text](modules/rich-text/README.md) |
| `fastlane/` | the store build |
| `../web/src/` | the modules shared with the website |

## Running

With Node 22, and Xcode or Android Studio for the native build:

```sh
npm ci
APP_VARIANT=prep npx expo run:ios      # or school; or run:android
```

This builds the app for a simulator or emulator and starts it. Expo Go
cannot run all of it, because of the native module. After the first build
`npm run prep` or `npm run school` is enough. To change from one app to the
other, add `--clean` to a new `npx expo prebuild` first.

Prep signs in at `app.danitex.org`; School at the school's own address under
`danitex.org`. You need an account there.

## Checking

```sh
npm run lint
npm run typecheck
NODE_PATH=$PWD/node_modules npm test
```

The type check reports one error here, the missing `sql.js` types, which
belong to the website. `NODE_PATH` lets the tests load the shared modules in
`../web`. Tests that read the server's or the website's files fail, as those
files are not in this copy. The scripts `gen`, `gen:golab`, `gen:mathlive`,
`test:scripts` and `update:safe` do not work here either.

## Store builds

GitHub Actions makes them with fastlane, started by hand: see the
[main README](../README.md#store-builds).
