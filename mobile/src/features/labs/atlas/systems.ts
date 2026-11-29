/// <reference types="expo/types" />
// The Body atlas's systems, read from the website's own content files
// (web/src/atlas/content/*.json, docs/labs-and-atlas.md): every file there
// is a system, so a system added for the website is in the app at its next
// build with no change here. metro.config.js lets the bundler see that
// folder. The files are plain data, drawn with react-native-svg here as
// with SVG on the website.
//
// Kept apart from the rest of the atlas because require.context is
// Metro's; the tests stand in for this module with the same files read
// from disk (atlas tests).
import { orderSystems } from "./order";
import type { AtlasSystem } from "./types";

const files = require.context("../../../../../web/src/atlas/content", false, /\.json$/);

export const systems: readonly AtlasSystem[] = orderSystems(files.keys().map((k) => files(k) as AtlasSystem));

export function systemOf(id: string | undefined): AtlasSystem | undefined {
  return systems.find((s) => s.id === id);
}
