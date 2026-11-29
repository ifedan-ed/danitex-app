// Copied from web/src/complabs/python/runner.ts; keep the two in step.
// The Python that runs a learner's program: the same text is run by
// Pyodide in the browser (pyWorker.ts) and by python3 in the tests, so a
// task's own solution is proved against its tests with a real Python.

export const PYODIDE_VERSION = '0.28.3';
// The Python that version of Pyodide is.
export const PYTHON_VERSION = '3.13';
export const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.mjs`;

// __danitex_run(code, stdin, calls) -> JSON: what was on the screen, what print() wrote, the
// error that stopped it (if any), and the value of each expression in
// `calls`, worked out in the program's own names after it has run.
// input() takes the next line of stdin and, as a terminal does, shows the
// prompt, what was typed and a new line.
export const RUNNER = `
import io, json, sys, traceback, builtins

def __danitex_run(code, stdin, calls):
    out = io.StringIO()
    said = io.StringIO()
    lines = stdin.split("\\n") if stdin != "" else []
    at = [0]

    def _input(prompt=""):
        out.write(str(prompt))
        if at[0] >= len(lines):
            raise EOFError("input() was called, but there is no more input")
        value = lines[at[0]]
        at[0] += 1
        out.write(value + "\\n")
        return value

    def _print(*args, sep=" ", end="\\n", file=None, flush=False):
        if out.tell() > 20000:
            raise RuntimeError("too much output")
        text = sep.join(str(a) for a in args) + end
        out.write(text)
        said.write(text)

    def problem(e):
        line = None
        if isinstance(e, SyntaxError):
            line = e.lineno
        else:
            for frame in traceback.extract_tb(e.__traceback__):
                if frame.filename == "<program>":
                    line = frame.lineno
        text = e.msg if isinstance(e, SyntaxError) else str(e)
        return {"type": type(e).__name__, "message": text, "line": line}

    names = {"__name__": "__main__", "input": _input, "print": _print}
    error = None
    results = []
    try:
        exec(compile(code, "<program>", "exec"), names)
    except BaseException as e:
        error = problem(e)
    if error is None:
        for expr in calls:
            try:
                value = eval(compile(expr, "<test>", "eval"), names)
                try:
                    json.dumps(value)
                except TypeError:
                    value = repr(value)
                results.append({"ok": True, "value": value})
            except BaseException as e:
                results.append({"ok": False, "error": problem(e)})
    return json.dumps({"stdout": out.getvalue(), "printed": said.getvalue(), "error": error, "results": results})
`;
