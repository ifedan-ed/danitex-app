// Saving a mark sheet as the teacher types (features/school/sheet.ts has the
// rules). A moment after the last key (SAVE_AFTER_MS) the changed marks go
// to the school (PUT /results/class-subjects/{id}/sheet); while there are
// unsent marks they are also kept on the phone (AsyncStorage, pendingKey),
// so a teacher in a classroom with no signal loses nothing: the marks go
// when the connection is back (NetInfo), or the next time the sheet opens.
//
// Only one save is on its way at a time; marks typed meanwhile go with the
// next one (markSent keeps them unsaved). A refusal from the school (a 4xx:
// the sheet was submitted meanwhile, a mark out of range) stops the
// automatic saves and is said on screen, rather than retried for ever.
//
// What the school took is also written into the sheet's query cache
// (sheetAfterSave): that cache is kept on the phone, and a sheet reopened
// from it must show the marks just saved, signal or none.
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";

import { api, ApiError } from "@/api/client";
import type { Sheet } from "@/api/school";
import { changes, changeCount, markSent, sheetAfterSave, sheetKey, type Grid, type SaveRow } from "./sheet";

export const SAVE_AFTER_MS = 900;
/** Offline, try again this often as well as when NetInfo says we're back. */
const RETRY_MS = 15_000;

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving"; count: number }
  | { kind: "saved"; at: number }
  | { kind: "offline"; count: number }
  | { kind: "refused"; message: string };

export function useMarkSaver(opts: {
  classSubjectId: number; termId: number; storageKey: string; grid: Grid | null;
  setGrid: (f: (g: Grid) => Grid) => void; reason?: string; enabled: boolean;
}) {
  const { classSubjectId, termId, storageKey, grid, setGrid, reason, enabled } = opts;
  const qc = useQueryClient();
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const busy = useRef(false);
  // The grid as now on screen, for the debounced save's timer and the
  // reconnect handler (their closures would hold an older one); written in
  // an effect, read only in those callbacks.
  const latest = useRef(grid);
  useEffect(() => { latest.current = grid; }, [grid]);

  // Leaving a sheet that saved anything, Scores' list ("12/25") is read
  // again: it said 2/25 after a mark was cleared, until a restart (Android
  // cloud test 2026-11-21). Once on leaving, not after every save.
  const savedAny = useRef(false);
  useEffect(() => () => {
    if (savedAny.current) void qc.invalidateQueries({ queryKey: ["school", "my-classes"] });
  }, [qc]);

  // Keep what is unsent on the phone, and forget it once everything is sent.
  useEffect(() => {
    if (!grid) return;
    const rows = changes(grid);
    (rows.length ? AsyncStorage.setItem(storageKey, JSON.stringify(rows)) : AsyncStorage.removeItem(storageKey)).catch(() => {});
  }, [grid, storageKey]);

  const send = useCallback(async () => {
    const g = latest.current;
    if (!g || busy.current || !enabled) return;
    const rows: SaveRow[] = changes(g);
    if (!rows.length) return;
    busy.current = true;
    const count = rows.reduce((n, r) => n + Object.keys(r.scores).length, 0);
    setState({ kind: "saving", count });
    try {
      await api.put("/api/v1/results/class-subjects/{id}/sheet",
        { term_id: termId, rows, ...(reason ? { reason } : {}) }, { params: { id: classSubjectId } });
      setGrid((cur) => markSent(cur, rows));
      qc.setQueryData<Sheet>(sheetKey(classSubjectId, termId), (s) => (s ? sheetAfterSave(s, rows) : s));
      savedAny.current = true;
      setState({ kind: "saved", at: Date.now() });
    } catch (e) {
      if (e instanceof ApiError && e.status !== 0 && e.status < 500) setState({ kind: "refused", message: e.message });
      else setState({ kind: "offline", count });
    } finally {
      busy.current = false;
    }
  }, [classSubjectId, termId, reason, enabled, setGrid, qc]);

  // A moment after the last change.
  const pending = grid ? changeCount(grid) : 0;
  useEffect(() => {
    if (!pending || state.kind === "refused" || !enabled) return;
    const t = setTimeout(send, SAVE_AFTER_MS);
    return () => clearTimeout(t);
  }, [grid, pending, send, state.kind, enabled]);

  // Offline: again when the connection is back, and every RETRY_MS.
  useEffect(() => {
    if (state.kind !== "offline") return;
    const t = setInterval(send, RETRY_MS);
    const off = NetInfo.addEventListener((s) => { if (s.isConnected) send(); });
    return () => { clearInterval(t); off(); };
  }, [state.kind, send]);

  return { state, pending, saveNow: send, clearRefusal: () => setState({ kind: "idle" }) };
}

/** Marks kept from an earlier visit to this sheet, if any. */
export async function loadPending(storageKey: string): Promise<SaveRow[]> {
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as SaveRow[]) : [];
  } catch {
    return [];
  }
}
