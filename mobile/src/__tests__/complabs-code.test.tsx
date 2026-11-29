// The programming labs on the phone: the editor's rules for what the
// phone's keyboard typed, the bridge between the website's client and the
// page in the web view (timing included), and the lab's screens worked as
// a learner would with a stand-in for the language. The real languages
// are proved elsewhere: Go's worker text in complabs-go.test.ts, Python's
// runner in complabs-python.test.ts.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { labOf } from "@/features/labs/computer/catalogue";
import { client, type WorkerRequest } from "@/features/labs/computer/code/client";
import { inserted, straightened, typedInto, widestLine, type Indenting } from "@/features/labs/computer/code/editor";
import { CodeHost } from "@/features/labs/computer/code/CodeHost";
import { connect, heard, pagePort, type ToPage } from "@/features/labs/computer/code/host";
import type { CodeRun, Job, Runner } from "@/features/labs/computer/code/marking";
import { pythonWorker } from "@/features/labs/computer/code/page";
import { GoLab } from "@/features/labs/computer/go/GoLab";
import { lessons as goLessons } from "@/features/labs/computer/go/go";
import { PythonLab } from "@/features/labs/computer/python/PythonLab";
import { lessons, mastery } from "@/features/labs/computer/python/python";
import { PYODIDE_VERSION } from "@/features/labs/computer/python/runner";

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());
// The app signed in at danitex's own address, as Prep is.
configure({ origin: "https://app.danitex.org", tokens: { access: "", refresh: "" }, save: () => undefined, signedOut: () => undefined });

const python: Indenting = { indent: "    ", opens: (l) => l.endsWith(":") };
const go: Indenting = { indent: "\t", opens: (l) => l.endsWith("{") || l.endsWith("("), closes: "}" };
const at = (n: number) => ({ start: n, end: n });
// Long enough for the client's queue to hand a job to its port.
const tick = () => new Promise((r) => setTimeout(r, 5));

describe("what the editor makes of the phone's keyboard", () => {
  it("Enter keeps the line's indentation, and adds a step after a line that opens a block", () => {
    const code = "if x > 0:";
    expect(typedInto(code, `${code}\n`, at(code.length), python)).toEqual({ code: "if x > 0:\n    ", caret: 14 });
    const inside = "if x:\n    y = 1";
    expect(typedInto(inside, `${inside}\n`, at(inside.length), python)).toEqual({ code: "if x:\n    y = 1\n    ", caret: inside.length + 5 });
    expect(typedInto("func main() {", "func main() {\n", at(13), go)).toEqual({ code: "func main() {\n\t", caret: 15 });
    // In the middle of the text, with an empty line after the cursor: the line the cursor was on decides.
    expect(typedInto("if x:\n\ny", "if x:\n\n\ny", at(5), python)).toEqual({ code: "if x:\n    \n\ny", caret: 10 });
  });

  it("a closing brace at the start of a line takes a step back; one Backspace takes a whole step of spaces", () => {
    expect(typedInto("f() {\n\tx()\n\t", "f() {\n\tx()\n\t}", at(12), go)).toEqual({ code: "f() {\n\tx()\n}", caret: 12 });
    expect(typedInto("if x:\n        ", "if x:\n       ", at(14), python)).toEqual({ code: "if x:\n    ", caret: 10 });
    // Not in indentation: one character goes, as typed.
    expect(typedInto("abc", "ab", at(3), python)).toEqual({ code: "ab" });
  });

  it("puts a phone's curly quotes and long dashes back as typed", () => {
    expect(straightened("print(\u201chi\u201d, \u2018x\u2019) \u2014 1")).toBe("print(\"hi\", 'x') -- 1");
    expect(typedInto("print(", "print(\u201c", at(6), python)).toEqual({ code: 'print("' });
    expect(typedInto("x ", "x \u2014", at(2), python)).toEqual({ code: "x --", caret: 4 });
  });

  it("a sign key goes in at the cursor, over what is selected", () => {
    expect(inserted("print", at(5), "(")).toEqual({ code: "print(", caret: 6 });
    expect(inserted("a + b", { start: 2, end: 3 }, "*")).toEqual({ code: "a * b", caret: 3 });
  });

  it("measures the longest line with a tab as the columns it takes", () => {
    expect(widestLine("ab\nabcd\n")).toBe(4);
    expect(widestLine("\tx")).toBe(9);
  });
});

describe("the bridge to the page", () => {
  const run: CodeRun = { stdout: "hi\n", printed: "hi\n", error: null, results: [] };
  const job: Job = { code: "print('hi')", stdin: "", calls: [] };
  const options = { worker: pagePort, firstMs: 90_000, runMs: 6_000, slow: "slow", failed: (why?: string) => `failed${why ? ` (${why})` : ""}` };

  it("keeps a job until the page has loaded, then gives the client the page's answer", async () => {
    const c = client(options);
    const answer = c.run(job);
    await tick();
    const sent: ToPage[] = [];
    const gone = connect((m) => sent.push(m));
    expect(sent).toHaveLength(1);
    const { id } = (sent[0] as { run: WorkerRequest }).run;
    heard(JSON.stringify({ reply: { id, ok: true, run } }));
    expect(await answer).toEqual(run);
    expect(c.started()).toBe(true);
    gone();
    // The page went (the lab was left): the client no longer takes the language as started.
    expect(c.started()).toBe(false);
  });

  it("stops a program that does not end by ending the page's worker, and says when the language could not load", async () => {
    // A program has 40 ms here, where the lab gives it six seconds.
    const c = client({ ...options, runMs: 40 });
    const sent: ToPage[] = [];
    const gone = connect((m) => sent.push(m));
    const first = c.run(job);
    await tick();
    heard(JSON.stringify({ reply: { id: (sent[0] as { run: WorkerRequest }).run.id, ok: true, run } }));
    await first;
    const endless = c.run({ ...job, code: "while True: pass" });
    await tick();
    expect(await endless).toBe("timeout");
    expect(sent[sent.length - 1]).toEqual({ stop: true });
    const again = c.run(job);
    await tick();
    heard(JSON.stringify({ reply: { id: (sent[sent.length - 1] as { run: WorkerRequest }).run.id, ok: false, why: "NetworkError" } }));
    expect(await again).toEqual({ failed: "failed (NetworkError)" });
    gone();
  });

  it("the web view holds the page at danitex's own address, takes jobs by injection and answers by message", async () => {
    const { injected } = jest.requireMock("react-native-webview") as { injected: jest.Mock };
    injected.mockClear();
    const view = await render(<CodeHost lang="go" />);
    const web = screen.getByTestId("web-view", { includeHiddenElements: true });
    expect(web.props.source.baseUrl).toBe("https://app.danitex.org");
    expect(web.props.source.html).toContain("/golab/golab-");
    const c = client(options);
    const answer = c.run(job);
    await tick();
    expect(injected).not.toHaveBeenCalled();
    await fireEvent(web, "loadEnd");
    const call = String(injected.mock.calls[0]![0]);
    expect(call).toMatch(/^window\.danitexCode\(\{"run":\{"id":\d+,"job":.*\}\}\);true;$/);
    const id = Number(/"id":(\d+)/.exec(call)![1]);
    await fireEvent(web, "message", { nativeEvent: { data: JSON.stringify({ reply: { id, ok: true, run } }) } });
    expect(await answer).toEqual(run);
    await view.unmount();
    expect(c.started()).toBe(false);
  });

  it("the Python worker is the website's Pyodide, at its pinned version", () => {
    expect(pythonWorker()).toContain(`https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.js`);
    expect(pythonWorker()).toContain("__danitex_run");
    // Its text is a whole script.
    expect(() => new Function(pythonWorker())).not.toThrow();
  });
});

// A stand-in for the language: says what it was given, as Python's runner answers.
const echo = (make: (job: Job) => Partial<CodeRun>): Runner => async (job) => ({ stdout: "", printed: "", error: null, results: [], ...make(job) });

describe("the lab's screens", () => {
  it("runs the example and shows what it prints, with the sign keys typing into the program", async () => {
    const jobs: Job[] = [];
    await render(<PythonLab lab={labOf("python")!} run={echo((job) => { jobs.push(job); return { stdout: "Hello, world\n" }; })} />);
    expect(screen.getAllByText("Nothing has been run yet. What the program prints will appear here.")).toHaveLength(2);
    const editor = screen.getByTestId("example-editor");
    expect(editor.props.value).toBe(lessons[0]!.example);
    // The cursor at the end, then the "(" key of the row over the keyboard.
    const end = lessons[0]!.example.length;
    await fireEvent(editor, "selectionChange", { nativeEvent: { selection: { start: end, end } } });
    await fireEvent.press(screen.getAllByTestId("sign-(")[0]!);
    expect(screen.getByTestId("example-editor").props.value).toBe(`${lessons[0]!.example}(`);
    await fireEvent.press(screen.getByTestId("example-run"));
    await waitFor(() => expect(screen.getByText("Hello, world")).toBeTruthy());
    expect(jobs[0]).toEqual({ code: `${lessons[0]!.example}(`, stdin: (lessons[0]!.exampleInput ?? "").replace(/\n+$/, ""), calls: [] });
  });

  it("puts an error plainly, with Go's own words set apart", async () => {
    await render(<GoLab lab={labOf("go")!} run={echo(() => ({ error: { type: "compile", message: "declared and not used: x", line: 8 } }))} />);
    await fireEvent.press(screen.getByTestId("example-run"));
    await waitFor(() => expect(screen.getByText(/^Line 8: x is declared but never used\./)).toBeTruthy());
    expect(screen.getByText("declared and not used: x")).toBeTruthy();
    expect(screen.getByTestId("example-editor").props.value).toBe(goLessons[0]!.example);
  });

  it("a program that does not end, and a language that could not load, are said in the output", async () => {
    let outcome: "timeout" | { failed: string } = "timeout";
    await render(<PythonLab lab={labOf("python")!} run={async () => outcome} />);
    await fireEvent.press(screen.getByTestId("example-run"));
    await waitFor(() => expect(screen.getByText(/^The program was stopped: it ran for several seconds/)).toBeTruthy());
    outcome = { failed: "Python could not be loaded. Check the connection." };
    await fireEvent.press(screen.getByTestId("example-run"));
    await waitFor(() => expect(screen.getByText("Python could not be loaded. Check the connection.")).toBeTruthy());
  });

  it("the mastery check hands each program in once and is passed when every test of every task passes", async () => {
    // The stand-in runs nothing: it answers each test with what that test wants, found by its input or call.
    const tests = mastery.flatMap((task) => task.tests);
    const right: Runner = echo((job) => {
      const test = tests.find((x) => (x.call ? job.calls[0] === x.call : (x.stdin ?? "") === job.stdin && job.calls.length === 0))!;
      return test.call ? { results: [{ ok: true, value: test.want }] } : { printed: `${(test.lines ?? []).join("\n")}\n` };
    });
    await render(<PythonLab lab={labOf("python")!} run={right} />);
    await fireEvent.press(screen.getByTestId("tab-check"));
    await fireEvent.press(screen.getByTestId("check-start"));
    for (const [i, task] of mastery.entries()) {
      expect(screen.getByText(`Task ${i + 1} of ${mastery.length}`)).toBeTruthy();
      expect(screen.getByTestId("task-editor").props.value).toBe("");
      await fireEvent.changeText(screen.getByTestId("task-editor"), task.solution);
      await fireEvent.press(screen.getByTestId("task-check"));
      await waitFor(() => expect(screen.getByText("Taken. It is marked at the end.")).toBeTruthy());
      await act(async () => { await fireEvent.press(screen.getByTestId("check-next")); });
    }
    expect(mockRecord).toHaveBeenCalledWith("python", { kind: "check", passed: true });
    expect(screen.getByText("Mastered: Programming in Python")).toBeTruthy();
    expect(screen.getByText(`${mastery.length} of ${mastery.length}`)).toBeTruthy();
  });

  it("a failed test in practice says why, and the task is not done until every test passes", async () => {
    const task = lessons[0]!.task;
    await render(<PythonLab lab={labOf("python")!} run={echo(() => ({ printed: "something else\n" }))} />);
    await fireEvent.press(screen.getByTestId("task-check"));
    await waitFor(() => expect(screen.getByText(`0 of ${task.tests.length} tests passed.`)).toBeTruthy());
    expect(screen.queryByTestId("lesson-next")).toBeNull();
    expect(mockRecord).not.toHaveBeenCalled();
  });
});
