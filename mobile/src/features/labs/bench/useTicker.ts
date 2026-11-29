// Copied from web/src/labs (same file name); keep the two in step.
import { useEffect, useRef } from 'react';

// Calls tick with the wall clock on every animation frame while something
// on the bench is moving. The clock is handed in, so a test can own time.
export function useTicker(moving: boolean, now: () => number, tick: (wall: number) => void) {
  const clock = useRef(now);
  const fn = useRef(tick);
  // Kept current after each render, in an effect rather than during render
  // (the React compiler's rule); the frame loop below reads them.
  useEffect(() => { clock.current = now; fn.current = tick; });
  useEffect(() => {
    if (!moving) return undefined;
    let frame = requestAnimationFrame(function step() {
      fn.current(clock.current());
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [moving]);
  return clock;
}
