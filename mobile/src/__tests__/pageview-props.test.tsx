// The calculator's maths page is a WebView. Android's native view manager
// casts dataDetectorTypes to an array; a plain string closed the whole app
// whenever the calculator opened (2026-11-21). Guard every WebView in the
// app against a string value for that prop.
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

test("no WebView passes dataDetectorTypes as a string", () => {
  const bad = files(join(__dirname, "..")).filter((p) =>
    /dataDetectorTypes\s*=\s*["']/.test(readFileSync(p, "utf8")),
  );
  expect(bad).toEqual([]);
});
