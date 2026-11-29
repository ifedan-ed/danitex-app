// A search box's words as asked of the server: the typed text once typing
// pauses, trimmed. Asking on every letter sent a request per keystroke and
// flashed the list away and back as each answer came in.
import { useEffect, useState } from "react";

export function useDebounced(typed: string, ms = 300): string {
  const [v, setV] = useState(typed.trim());
  useEffect(() => {
    const t = setTimeout(() => setV(typed.trim()), ms);
    return () => clearTimeout(t);
  }, [typed, ms]);
  return v;
}
