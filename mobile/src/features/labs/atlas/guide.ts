// Copied from web/src/atlas/guide.ts (the guide's rules, no drawing in
// them); keep the two in step: where a part linked from a card is drawn,
// and which cards explain a part, so the drawing and the words lead to
// each other.
import type { AtlasCard, AtlasSystem } from "./types";

/** A card by where it stands: its section's index and its own in that section. */
export interface CardAt { section: number; card: number }

/** The figure (its index) a part is drawn in, or -1. Part ids are unique
 * across the atlas, so the first figure is the one. */
export function figureOf(system: AtlasSystem, part: string): number {
  return system.figures.findIndex((f) => f.parts.some((p) => p.id === part));
}

/** For each part, the cards that link to it, in reading order, once each. */
export function cardsByPart(system: AtlasSystem): ReadonlyMap<string, readonly (CardAt & { title: string })[]> {
  const out = new Map<string, (CardAt & { title: string })[]>();
  system.guide.sections.forEach((s, section) => s.cards.forEach((c: AtlasCard, card) => {
    for (const l of c.links ?? []) {
      const list = out.get(l.part) ?? [];
      if (!list.some((x) => x.section === section && x.card === card)) list.push({ section, card, title: c.title });
      out.set(l.part, list);
    }
  }));
  return out;
}

/** How many cards the guide has, for its heading. */
export const cardCount = (system: AtlasSystem): number => system.guide.sections.reduce((n, s) => n + s.cards.length, 0);
