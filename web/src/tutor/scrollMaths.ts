// The arithmetic of the tutor's scrolling, shared by the website
// (chatScroll.ts) and the Prep and School apps (mobile/src/features/learn/
// useThreadScroll.ts), so both place a question and size the room under it
// the same way. No imports: the apps load this file from the web tree, and
// anything it imported would be resolved twice. Positions are in pixels
// from the top of the thread's scrolling content.

// Room left above the pinned question, so it does not sit flush against
// the thread's top edge.
export const PIN_GAP = 16;

// spacerFor is the spacer's height that lets `target` (the scroll position
// putting the question at the top) be reached: the thread must be at least
// target + one view tall. `without` is the thread's height with no spacer.
// Never negative: when the answer is long enough there is nothing to add.
export function spacerFor(target: number, view: number, without: number): number {
  return Math.max(0, Math.ceil(target + view - without));
}

// landingFor is where opening a conversation lands: the last question at
// the top when that is reachable, otherwise the very end (`max`), where a
// short last exchange is in view whole.
export function landingFor(target: number, max: number): number {
  return Math.max(0, Math.min(target, max));
}
