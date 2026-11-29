// Copied from web/src/labs (same file name); keep the two in step.
import { useEffect, useRef } from 'react';
import type { BenchEvent } from './guide';

// Tells the guide about something that happens on a bench without being
// pressed: a colour that changes as acid runs in, a rule that comes level,
// a thermometer that reaches its mark. `state` is what the bench shows now
// (null for nothing to say). The guide is told once each time it becomes
// something new, never on every frame it stays so. It is told `event`, or
// the state itself where the state is the event's name; a state such as
// "level at 50 g" lets the same event be told again for the next mass.
export function useBenchEvent(onEvent: ((event: BenchEvent) => void) | undefined, state: string | null, event?: BenchEvent): void {
  const tell = useRef(onEvent);
  const name = useRef(event);
  // Kept current after each render (effects run in order, so before the
  // one below reads them); written in an effect, not during render.
  useEffect(() => { tell.current = onEvent; name.current = event; });
  useEffect(() => {
    if (state !== null) tell.current?.(name.current ?? state);
  }, [state]);
}
