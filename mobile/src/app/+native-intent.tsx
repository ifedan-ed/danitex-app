// Links from outside the app (docs/mobile-apps.md, "Links into the app"):
// see lib/incoming.ts. Never throws: an error here would close the app.
import { systemPath } from "@/lib/incoming";

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    return systemPath(path, initial);
  } catch {
    return initial ? "/" : null;
  }
}
