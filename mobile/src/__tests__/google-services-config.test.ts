// Android's Firebase file (app.config.ts, android.googleServicesFile) comes
// only from the EAS file variable GOOGLE_SERVICES_JSON: set, the build gets
// that path; unset, the config names no file at all (no guessed default
// path that a build would then fail on).
import appConfig from "../../app.config";

const KEY = "GOOGLE_SERVICES_JSON";

function android() {
  return (appConfig({ config: {} } as never).android ?? {}) as { googleServicesFile?: string };
}

describe("android.googleServicesFile", () => {
  const saved = process.env[KEY];
  afterEach(() => {
    if (saved === undefined) delete process.env[KEY];
    else process.env[KEY] = saved;
  });

  it("is the EAS file variable's path when it is set", () => {
    process.env[KEY] = "/home/expo/workingdir/env/google-services.json";
    expect(android().googleServicesFile).toBe("/home/expo/workingdir/env/google-services.json");
  });

  it("is left out when the variable is not set", () => {
    delete process.env[KEY];
    expect("googleServicesFile" in android()).toBe(false);
  });
});
