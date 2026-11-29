// What calls for a new native build (the runtime version over-the-air updates
// are matched on): everything Expo counts by default, less inputs that never
// touch native code: package.json's scripts (test and tooling commands),
// .gitignore, and eas.json, which says how EAS builds, not what is built.
// PedsHub learnt this the hard way (its RELEASING.md): with them counted, a
// change to eas.json alone stranded installed phones on their last update.
//
// Also left out: Firebase's google-services.json (app.config.ts), which an EAS
// build reads from the file variable GOOGLE_SERVICES_JSON, written to
// eas-environment-secrets/<hash> outside the project. The machine that starts
// a build or publishes an update has no copy, so with it counted the two
// fingerprints never match: EAS stopped the first Play builds ("Runtime
// version mismatch", 2026-11-25) and updates would never reach Android phones.
// No JavaScript reads the file, so an update made without it runs on a build
// made with it; a changed google-services.json still needs a new build.
/** @type {import('expo/fingerprint').Config} */
const { SourceSkips } = require('expo/fingerprint');

module.exports = {
  sourceSkips: SourceSkips.PackageJsonScriptsAll | SourceSkips.GitIgnore,
  ignorePaths: ['eas.json', '**/eas-environment-secrets/**'],
};
