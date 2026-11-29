// Programming in Python on the phone (web/src/complabs/python/PythonLab.tsx):
// six lessons each with a program to run and change and a task marked by
// tests, the syllabus's algorithms as practice, and the mastery check:
// three programs written unaided. Programs run in real Python, Pyodide in
// the phone's web view (code/page.ts), with the website's own timing: a
// program that does not end is stopped after six seconds. The tests put
// their own runner in.
import type { LabInfo } from "../catalogue";
import { client } from "../code/client";
import { CodeHost } from "../code/CodeHost";
import { CodeLab, type Language } from "../code/CodeLab";
import { pagePort } from "../code/host";
import type { Runner } from "../code/marking";
import { lessons, mastery, practice, words } from "./python";
import { PYODIDE_VERSION, PYTHON_VERSION } from "./runner";

const runner = client({
  worker: pagePort,
  firstMs: 90_000,
  runMs: 6_000,
  slow: "Python took too long to load. Check the internet connection and run it again.",
  failed: (why) => `Python could not be loaded${why ? ` (${why})` : ""}. It is fetched from the internet the first time: check the connection and run it again.`,
});

const python: Language = {
  name: "Python",
  started: runner.started,
  words,
  indent: "    ",
  opens: (line) => line.endsWith(":"),
  keys: ["(", ")", ":", '"', "'", "=", "+", "-", "*", "/", "%", "<", ">", "[", "]", ",", ".", "_", "#", "!", "{", "}"],
  lessons, practice, mastery,
  starting: "Starting Python: the first run takes a little while…",
  stopped: "The program was stopped: it ran for several seconds without finishing. A while loop whose condition never becomes false does that.",
  note: `Programs run on this phone, in Python ${PYTHON_VERSION} (Pyodide ${PYODIDE_VERSION}). Python is fetched from the internet the first time a program is run, which can take a little while; after that it is quick.`,
};

export function PythonLab({ lab, run }: { lab: LabInfo; run?: Runner }) {
  return <CodeLab lab={lab} lang={python} run={run ?? runner.run} host={run ? undefined : <CodeHost lang="python" />} />;
}
