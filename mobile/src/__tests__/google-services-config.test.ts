// Android's Firebase file (app.config.ts, android.googleServicesFile) comes
// only from the EAS file variable GOOGLE_SERVICES_JSON: set, the build gets
// that path; unset, the config names no file at all (no guessed default
// path that a build would then fail on).
import appConfig from "../../app.config";

function android() {
  return (appConfig({ config: {} } as never).android ?? {}) as { googleServicesFile?: string };
}

describe("android.googleServicesFile", () => {
  // Named in full each time: Expo inlines process.env.NAME only when the
  // name is written out, so app.config.ts reads it that way too.
  const saved = process.env.GOOGLE_SERVICES_JSON;
  afterEach(() => {
    if (saved === undefined) delete process.env.GOOGLE_SERVICES_JSON;
    else process.env.GOOGLE_SERVICES_JSON = saved;
  });

  it("is the EAS file variable's path when it is set", () => {
    process.env.GOOGLE_SERVICES_JSON = "/home/expo/workingdir/env/google-services.json";
    expect(android().googleServicesFile).toBe("/home/expo/workingdir/env/google-services.json");
  });

  it("is left out when the variable is not set", () => {
    delete process.env.GOOGLE_SERVICES_JSON;
    expect("googleServicesFile" in android()).toBe(false);
  });
});
