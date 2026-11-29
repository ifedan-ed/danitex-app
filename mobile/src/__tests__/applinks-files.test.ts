// The links each app claims (app.config.ts) and the files the websites
// serve for them (site/danitex.org/.well-known for danitex.org, and
// web/public/.well-known for app.danitex.org and every school's address)
// must agree, or the phone quietly opens the browser instead of the app
// (docs/mobile-apps.md, "Links into the app"). Both apps' configurations are
// read here whichever APP_VARIANT the run names.
import { readFileSync } from "fs";
import { join } from "path";

import appConfig from "../../app.config";

const TEAM = "BCNM824X74";
const ROOT = join(__dirname, "../../..");
const json = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const APEX = "site/danitex.org/.well-known/";
const SUBDOMAINS = "web/public/.well-known/";

function configOf(variant: "prep" | "school") {
  const was = process.env.APP_VARIANT;
  process.env.APP_VARIANT = variant;
  try {
    // The nested native settings are read as plain data.
    return appConfig({ config: {} } as never) as any;
  } finally {
    process.env.APP_VARIANT = was;
  }
}

// Each claim as host and path prefix: Android's intent filters, which must
// be the iPhone's applinks hosts too.
function claims(variant: "prep" | "school") {
  const c = configOf(variant);
  const android: { host: string; pathPrefix: string }[] = c.android.intentFilters
    .filter((f: { autoVerify?: boolean }) => f.autoVerify)
    .flatMap((f: { data: { scheme: string; host: string; pathPrefix: string }[] }) => f.data.map((d) => {
      expect(d.scheme).toBe("https");
      return { host: d.host, pathPrefix: d.pathPrefix };
    }));
  const ios = (c.ios.associatedDomains as string[]).filter((d) => d.startsWith("applinks:")).map((d) => d.slice("applinks:".length));
  expect([...new Set(android.map((a) => a.host))].sort()).toEqual(ios.sort());
  return { id: c.ios.bundleIdentifier as string, pkg: c.android.package as string, android };
}

// The apple-app-site-association the phone reads for a host: a wildcard's
// at its parent (danitex.org), an exact host's at that host.
function aasaFor(host: string) {
  return json(host.startsWith("*.") ? `${APEX}apple-app-site-association` : `${SUBDOMAINS}apple-app-site-association`);
}

function pathsFor(aasa: { applinks: { details: { appIDs: string[]; components: { "/": string }[] }[] } }, appID: string): string[] {
  return aasa.applinks.details.filter((d) => d.appIDs.includes(appID)).flatMap((d) => d.components.map((c) => c["/"]));
}

test.each(["prep", "school"] as const)("every path %s claims is listed for it in the file the phone reads", (variant) => {
  const { id, android } = claims(variant);
  for (const { host, pathPrefix } of android) {
    expect(pathsFor(aasaFor(host), `${TEAM}.${id}`)).toContain(`${pathPrefix}*`);
    // A school's address serves web/public's file too: the same paths, so
    // the answer does not hang on which file the phone happens to read.
    if (host.startsWith("*.")) expect(pathsFor(json(`${SUBDOMAINS}apple-app-site-association`), `${TEAM}.${id}`)).toContain(`${pathPrefix}*`);
  }
});

test("Prep claims only the platform's address; School every school's, exams and sign-in codes", () => {
  expect(claims("prep").android).toEqual([{ host: "app.danitex.org", pathPrefix: "/qr/" }]);
  expect(claims("school").android).toEqual([{ host: "*.danitex.org", pathPrefix: "/exams/" }, { host: "*.danitex.org", pathPrefix: "/qr/" }]);
});

test("both sites' assetlinks.json name both apps for their links, and danitex.org for their passkeys", () => {
  for (const file of [APEX, SUBDOMAINS]) {
    const links: { relation: string[]; target: { package_name: string; sha256_cert_fingerprints: string[] } }[] = json(`${file}assetlinks.json`);
    for (const variant of ["prep", "school"] as const) {
      const entry = links.find((l) => l.target.package_name === claims(variant).pkg);
      expect(entry?.relation).toContain("delegate_permission/common.handle_all_urls");
      if (file === APEX) expect(entry?.relation).toContain("delegate_permission/common.get_login_creds");
      expect(entry?.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);
    }
  }
});

test("passkeys stay with danitex.org for both apps", () => {
  const web = json(`${APEX}apple-app-site-association`).webcredentials.apps;
  expect(web).toEqual([`${TEAM}.org.danitex.prep`, `${TEAM}.org.danitex.school`]);
  for (const v of ["prep", "school"] as const) expect(configOf(v).ios.associatedDomains).toContain("webcredentials:danitex.org");
});
