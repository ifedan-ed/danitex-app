// Copied from web/src/atlas/study.ts; keep the two in step. Only the card type
// comes from the app's generated API types.
// The atlas's quiz and flashcards, apart from React: the order parts are
// asked in, which cards a sitting deals, and how a schedule is said.

import type { components } from '@/api/schema';
import type { AtlasPart } from './types';

export type AtlasCard = components['schemas']['AtlasCardOut'];

// A small seeded generator (mulberry32): the same seed asks in the same
// order, so a test knows what comes next.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  const next = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

// A quiz asks every part once, in a shuffled order; `only` keeps it to the
// parts missed last time.
export function quizOrder(parts: readonly AtlasPart[], seed: number, only?: readonly string[]): AtlasPart[] {
  const asked = only && only.length > 0 ? parts.filter((p) => only.includes(p.id)) : parts;
  return shuffled(asked, seed);
}

export function percent(score: number, total: number): number {
  return total > 0 ? Math.floor((score * 100) / total) : 0;
}

// What a sitting deals: the cards due now, soonest first, then the parts
// never reviewed, in the atlas's own order. A card not yet due waits.
export function dealt(parts: readonly AtlasPart[], cards: readonly AtlasCard[], now: Date): AtlasPart[] {
  const byPart = new Map(cards.map((c) => [c.part_id, c]));
  const due = parts
    .filter((p) => { const c = byPart.get(p.id); return c !== undefined && new Date(c.due_at) <= now; })
    .sort((a, b) => new Date(byPart.get(a.id)?.due_at ?? 0).getTime() - new Date(byPart.get(b.id)?.due_at ?? 0).getTime());
  return [...due, ...parts.filter((p) => !byPart.has(p.id))];
}

// When the next card of these parts comes due, or null when none is waiting.
export function nextDue(parts: readonly AtlasPart[], cards: readonly AtlasCard[]): Date | null {
  const ids = new Set(parts.map((p) => p.id));
  const times = cards.filter((c) => ids.has(c.part_id)).map((c) => new Date(c.due_at).getTime());
  return times.length > 0 ? new Date(Math.min(...times)) : null;
}

// When a card comes back, in words: "in 10 minutes", "tomorrow", "in 3 days".
export function comesBack(card: AtlasCard): string {
  if (card.last_grade === 'again' || card.interval_days === 0) return 'in 10 minutes';
  return card.interval_days === 1 ? 'tomorrow' : `in ${card.interval_days} days`;
}
