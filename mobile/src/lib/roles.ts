// What the person signed in to a school is there (GET /api/v1/school/my-roles):
// a teacher, a student, a parent, the office, the gate, a house master, and
// which of their views of the school they are in. The School app's tabs,
// Home, More and screens are built from it; Prep has no school, so nothing
// is asked there.
//
// Views (docs/web.md, "The view switcher"; docs/mobile-apps.md, "Several
// roles: the view switcher"): a person's roles group into four views, the
// office (admin, bursar), staff (teacher, house master, gateman, bus
// driver, librarian), parent and student, as the website and the API group them
// (web/src/layout/roles.ts, internal/api/school_views.go). The app shows one
// view at a time: the one last chosen at this school (kept by the API, so
// the website and the phone agree), else the first the person holds. A
// view is only what is shown: `held` keeps every role, for what a screen
// lets the person do, and the API checks those anyway.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { VARIANT } from "./config";

type MyRoles = components["schemas"]["MyRolesOutBody"];
export type SchoolView = NonNullable<MyRoles["views"]>[number];

/** The roles as a screen asks about them. */
export type RoleFlags = {
  roles: string[];
  office: boolean;
  teaches: boolean;
  student: boolean;
  parent: boolean;
  gate: boolean;
  houseMaster: boolean;
  /** The bus driver: records the bus's drop and pick-up at the gate. */
  driver: boolean;
  bursar: boolean;
  /** Keeps the school's own library (docs/school-library.md). */
  librarian: boolean;
};

export type SchoolRoles = RoleFlags & {
  ready: boolean;
  /** The views the person's roles give, in viewOrder. One or none: no switcher. */
  views: SchoolView[];
  /** The view shown; undefined for somebody with no role here. */
  view: SchoolView | undefined;
  /** The view's name ("Principal", "Parent"), "" without one. */
  viewName: string;
  /** Each held view's name, for the switcher. */
  names: Partial<Record<SchoolView, string>>;
  /** Every role held, whatever the view: for what the person may do. */
  held: RoleFlags;
  /** The school's own library has books: everyone is offered the ones they have. */
  schoolBooks?: boolean;
};

// The order the website and the API list them in, and the default: the
// first held (the office before staff before parent before student).
export const viewOrder: readonly SchoolView[] = ["office", "staff", "parent", "student"];

const viewOfRole: Record<string, SchoolView> = {
  admin: "office", bursar: "office",
  teacher: "staff", house_master: "staff", gateman: "staff", driver: "staff", librarian: "staff",
  parent: "parent", student: "student",
};

/** The roles as the app uses them; pure, so the tests can hold it. A
 * platform admin is the school's admin, as on the website and in the API. */
export function rolesFrom(list: readonly string[] | null | undefined, platformAdmin = false): RoleFlags {
  const roles = [...(list ?? [])];
  const has = (r: string) => roles.includes(r);
  return {
    roles,
    office: has("admin") || platformAdmin,
    teaches: has("teacher"),
    student: has("student"),
    parent: has("parent"),
    gate: has("gateman"),
    houseMaster: has("house_master"),
    driver: has("driver"),
    bursar: has("bursar"),
    librarian: has("librarian"),
  };
}

/** The views a person's roles give, in viewOrder. */
export function viewsFor(list: readonly string[] | null | undefined, platformAdmin = false): SchoolView[] {
  const held = new Set((list ?? []).map((r) => viewOfRole[r]).filter(Boolean));
  if (platformAdmin) held.add("office");
  return viewOrder.filter((v) => held.has(v));
}

/** The view to show: the one chosen, while still held, else the first. */
export function chosenView(views: readonly SchoolView[], chosen: string | null | undefined): SchoolView | undefined {
  return chosen && (views as readonly string[]).includes(chosen) ? (chosen as SchoolView) : views[0];
}

/** The view's name, as the website's "Viewing as" says it: the office is
 * the principal's only for an admin; a bursar's is the office. */
export function viewLabel(view: SchoolView, list: readonly string[] | null | undefined, platformAdmin = false): string {
  if (view === "office") return (list ?? []).includes("admin") || platformAdmin ? "Principal" : "Office";
  return { staff: "Staff", parent: "Parent", student: "Student" }[view];
}

/** The roles as one view sees them: only that view's (a platform admin is
 * the school's admin in the office's view alone). */
export function inView(list: readonly string[] | null | undefined, platformAdmin: boolean, view: SchoolView | undefined): RoleFlags {
  if (!view) return rolesFrom(list, platformAdmin);
  return rolesFrom((list ?? []).filter((r) => viewOfRole[r] === view), platformAdmin && view === "office");
}

/** Everything a screen needs from my-roles, for the view shown. Pure. */
export function schoolRolesFrom(data: Partial<Pick<MyRoles, "roles" | "platform_admin" | "view" | "keeps_house" | "school_books">> | undefined, ready: boolean): SchoolRoles {
  // A teacher who looks after a house (keeps_house: its master or head,
  // without the house_master role) is that house's master on every screen,
  // in the staff view, as the website shows them.
  const list = data?.keeps_house && (data.roles ?? []).includes("teacher") && !(data.roles ?? []).includes("house_master")
    ? [...(data.roles ?? []), "house_master"] : data?.roles ?? [];
  const pa = data?.platform_admin ?? false;
  const views = viewsFor(list, pa);
  const view = chosenView(views, data?.view);
  const names = Object.fromEntries(views.map((v) => [v, viewLabel(v, list, pa)])) as Partial<Record<SchoolView, string>>;
  return { ready, views, view, viewName: view ? names[view]! : "", names, held: rolesFrom(list, pa), schoolBooks: data?.school_books ?? false, ...inView(list, pa, view) };
}

export const ROLES_KEY = ["school", "my-roles"] as const;

export function useSchoolRoles(): SchoolRoles {
  const q = useQuery({
    queryKey: ROLES_KEY,
    queryFn: () => api.get("/api/v1/school/my-roles"),
    enabled: VARIANT === "school",
    staleTime: 5 * 60_000,
  });
  return schoolRolesFrom(q.data, VARIANT === "prep" || q.isSuccess);
}

/** Switching view: shown at once, since the cached my-roles (which this
 * phone keeps per person and school, and wipes on signing out) is changed
 * to say it, and remembered by the API for the website and the next phone.
 * If the API cannot remember it the view goes back, as on the website, so
 * the phone never says one view and the website another; onError says why. */
export function useSwitchView(onError?: (e: unknown) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (view: SchoolView) => api.put("/api/v1/school/my-view", { view }),
    onMutate: async (view: SchoolView) => {
      await qc.cancelQueries({ queryKey: ROLES_KEY });
      const before = qc.getQueryData<MyRoles>(ROLES_KEY);
      if (before) qc.setQueryData<MyRoles>(ROLES_KEY, { ...before, view });
      return { before };
    },
    onError: (e, _view, ctx) => {
      if (ctx?.before) qc.setQueryData(ROLES_KEY, ctx.before);
      onError?.(e);
    },
  });
}
