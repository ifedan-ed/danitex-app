// Programming in Go on the phone (web/src/complabs/go/GoLab.tsx): nine
// lessons each with a program to run and change and a task marked by
// tests, the syllabus's algorithms as practice, and the mastery check:
// four programs written unaided. Programs are checked by Go's own
// type-checker and run by Yaegi, the website's build (tools/golab-wasm) in
// the phone's web view (code/page.ts), with the website's own timing. The
// tests put their own runner in.
import type { LabInfo } from "../catalogue";
import { client } from "../code/client";
import { CodeHost } from "../code/CodeHost";
import { CodeLab, type Language } from "../code/CodeLab";
import { pagePort } from "../code/host";
import type { Runner } from "../code/marking";
import { GO_VERSION, YAEGI_VERSION } from "./build";
import { lessons, mastery, practice, words } from "./go";

const runner = client({
  worker: pagePort,
  // The first run fetches about 3.5 MB (compressed) and starts it.
  firstMs: 90_000,
  runMs: 6_000,
  slow: "Go took too long to load. Check the internet connection and run it again.",
  failed: (why) => `Go could not be loaded${why ? ` (${why})` : ""}. It is fetched from danitex the first time a program is run: check the connection and run it again.`,
});

const go: Language = {
  name: "Go",
  started: runner.started,
  words,
  indent: "\t",
  opens: (line) => line.endsWith("{") || line.endsWith("("),
  closes: "}",
  says: "Go says: ",
  keys: ["{", "}", "(", ")", '"', ":=", "=", ".", ",", "+", "-", "*", "/", "%", "<", ">", "[", "]", "&", "!", "'", "_", ";"],
  lessons, practice, mastery,
  starting: "Starting Go: the first run fetches it, which takes a little while…",
  stopped: "The program was stopped: it ran for several seconds without finishing. A for loop whose condition never becomes false does that.",
  note: `Programs run on this phone. Each is first checked as the Go ${GO_VERSION} compiler checks it, with Go's own words for what is wrong, and then run by Yaegi ${YAEGI_VERSION}, a Go interpreter. The packages are fmt, bufio, os, strconv, strings, math and sort. Go is fetched from danitex the first time a program is run (about 3.5 MB); after that it is quick.`,
};

export function GoLab({ lab, run }: { lab: LabInfo; run?: Runner }) {
  return <CodeLab lab={lab} lang={go} run={run ?? runner.run} host={run ? undefined : <CodeHost lang="go" />} />;
}
