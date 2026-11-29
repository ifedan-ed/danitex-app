// Asks again for a screen's figures each time the person comes back to it.
//
// Tab screens and screens under another in the stack stay mounted, so a
// query read when the screen first opened is still what it shows after the
// person went somewhere that changed it: Prep's Home kept "0 of 20
// answered" on its Carry on card after four answers until pulled down (the
// APK test, 2026-11-17). The app's own refresh on coming back to the front
// (app/_layout.tsx) is for the app, not for moving between its screens.
//
// The first focus is the screen opening, when its queries load anyway, so
// only later ones ask; each asks only for the queries named, and a query
// with no screen showing it is merely marked old, not fetched.
import { useCallback, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";

export function useFreshOnReturn(keys: readonly QueryKey[]) {
  const qc = useQueryClient();
  const opened = useRef(false);
  // By value: a new array of the same keys each render must not make a
  // new effect (which would ask again on every render while focused).
  const named = JSON.stringify(keys);
  useFocusEffect(useCallback(() => {
    if (!opened.current) { opened.current = true; return; }
    for (const queryKey of JSON.parse(named) as QueryKey[]) void qc.invalidateQueries({ queryKey, exact: true });
  }, [qc, named]));
}
