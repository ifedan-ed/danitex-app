// The school the School app talks to: chosen once, from danitex's school
// finder (GET /api/v1/directory/schools on danitex's own address), and kept
// with the sign-in. The API knows the school from the address a request goes
// to, as the website does, so the app talks to the school's own address from
// then on (docs/mobile-apps.md, "Finding a school in the School app").
import type { components } from "@/api/schema";
import { ApiError, refusal } from "@/api/client";
import { BASE_DOMAIN, originOf, PLATFORM_HOST } from "./config";

export type School = components["schemas"]["DirectorySchoolOut"];

/** Schools whose name or address holds `q` (the first 20 when it is empty). */
export async function findSchools(q: string, signal?: AbortSignal): Promise<School[]> {
  let res: Response;
  try {
    res = await fetch(`${originOf(PLATFORM_HOST)}/api/v1/directory/schools?q=${encodeURIComponent(q.trim())}`, {
      headers: { Accept: "application/json" }, signal,
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError(0, "danitex could not be reached. Check your connection.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const r = refusal(data, res.status);
    throw new ApiError(res.status, r.message, r.reason);
  }
  return (data as School[] | null) ?? [];
}

/** A school's address typed by hand ("kings", "kings.danitex.org" or a
 * pasted https://kings.danitex.org/...), for a school that chose not to be
 * listed in the finder: its host, or null when it is not a school address
 * under danitex's domain. Schools on their own domains are reached by their
 * danitex address, which every school keeps. */
export function schoolHostFrom(typed: string): string | null {
  let t = typed.trim().toLowerCase();
  t = t.replace(/^https?:\/\//, "").split(/[/?#]/)[0];
  if (!t) return null;
  if (!t.includes(".")) t = `${t}.${BASE_DOMAIN}`;
  if (!t.endsWith(`.${BASE_DOMAIN}`)) return null;
  const slug = t.slice(0, -(BASE_DOMAIN.length + 1));
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) return null;
  // danitex's own addresses are not schools.
  if (["www", "app", "api", "sso", "auth", "id", "schools"].includes(slug) || `${slug}.${BASE_DOMAIN}` === PLATFORM_HOST) return null;
  return t;
}
