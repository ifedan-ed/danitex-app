// The order the atlas offers its systems in. The website lists them by
// their weight in the WAEC and NECO biology syllabuses (web/src/atlas/
// content.ts); the files themselves carry no order, so the same order is
// kept here, and a system this list does not name yet (one just added to
// the website) comes after these, by name, rather than being left out.
import type { AtlasSystem } from "./types";

const syllabusOrder = ["circulatory", "excretory", "digestive", "respiratory", "nervous", "sense-organs", "skeletal", "reproductive", "endocrine",
  "teeth", "immune"];

export function orderSystems(list: readonly AtlasSystem[]): AtlasSystem[] {
  const rank = (s: AtlasSystem) => { const i = syllabusOrder.indexOf(s.id); return i < 0 ? syllabusOrder.length : i; };
  return list.filter((s) => s && s.format === 1).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
