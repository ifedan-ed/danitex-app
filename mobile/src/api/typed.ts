// Types that read the generated schema (schema.d.ts, `npm run gen`): which
// paths take which method, and for each call its path parameters, query,
// body and the JSON it answers. The client (client.ts) is typed by these, so
// a call to a path the API does not have, a body of the wrong shape, or a
// screen reading a field the API no longer sends is a type error here, not a
// broken screen on a phone.
import type { paths } from "./schema";

export type Method = "get" | "post" | "put" | "patch" | "delete";

/** The paths that have this method. */
export type PathsWith<M extends Method> = {
  [P in keyof paths]: paths[P][M] extends undefined | never ? never : P;
}[keyof paths];

type Op<P extends keyof paths, M extends Method> = NonNullable<paths[P][M]>;

type JsonOf<R> = R extends { content: { "application/json": infer J } } ? J : undefined;

/** What a call answers on success: its 200 (or 201) JSON; undefined for a 204. */
export type Answer<P extends keyof paths, M extends Method> =
  Op<P, M> extends { responses: infer R }
    ? 200 extends keyof R ? JsonOf<R[200]> : 201 extends keyof R ? JsonOf<R[201]> : undefined
    : never;

/** The JSON body a call takes, without Huma's `$schema` (never sent). */
export type BodyOf<P extends keyof paths, M extends Method> =
  Op<P, M> extends { requestBody: { content: { "application/json": infer B } } }
    ? Omit<B, "$schema">
    : Op<P, M> extends { requestBody?: { content: { "application/json": infer B } } }
      ? Omit<B, "$schema">
      : never;

export type PathParams<P extends keyof paths, M extends Method> =
  Op<P, M> extends { parameters: { path: infer PP } } ? PP : never;

export type QueryOf<P extends keyof paths, M extends Method> =
  Op<P, M> extends { parameters: { query?: infer Q } } ? Q : never;

/** Path parameters and query for a call; `params` only when the path has some. */
export type Args<P extends keyof paths, M extends Method> =
  ([PathParams<P, M>] extends [never] ? { params?: undefined } : { params: PathParams<P, M> }) &
  ([QueryOf<P, M>] extends [never] | [undefined] ? { query?: undefined } : { query?: QueryOf<P, M> }) & {
    headers?: Record<string, string>;
    signal?: AbortSignal;
    /** Let a small POST finish while a browser page closes. */
    keepalive?: M extends "post" ? boolean : never;
    /** Proven by something else than the account (a reference and PIN): the
     * call goes without the sign-in, and its 401 is that proof refused,
     * never the account's sign-in ending. */
    public?: boolean;
  };

/** The path with its {name} parts filled in, each escaped. */
export function fillPath(path: string, params?: Record<string, string | number>): string {
  return path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const v = params?.[name];
    if (v === undefined) throw new Error(`${path}: the ${name} part is missing`);
    return encodeURIComponent(String(v));
  });
}

/** A query string from the set values, with its "?". An array is one
 * comma-separated value: the API's parameters are declared explode: false
 * (Huma's form, ?topic_id=3,5), and a repeated key would be read as its
 * first value only. */
export function queryString(query?: Record<string, unknown>): string {
  if (!query) return "";
  const parts: string[] = [];
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    const value = Array.isArray(v) ? v.map(String).join(",") : String(v);
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(value)}`);
  }
  return parts.length ? `?${parts.join("&")}` : "";
}

/** The trailing arguments of a call: required when the path has {parts},
 * so a call that forgets a session's id is a type error. */
export type Rest<P extends keyof paths, M extends Method> =
  [PathParams<P, M>] extends [never] ? [args?: Args<P, M>] : [args: Args<P, M>];
