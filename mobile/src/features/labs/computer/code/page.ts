// The page that runs a learner's program on the phone. React Native's own
// JavaScript engine (Hermes) has no WebAssembly, but the phone's web view
// has, so the same interpreters the website uses run there: Pyodide for
// Python, the lab's own Go build (tools/golab-wasm) for Go. The page is a
// string of HTML with no screen of its own: it holds one Web Worker with
// the language in it and passes jobs and answers between the app and that
// worker, in the website's own messages (client.ts). The program runs in
// the worker, never on the page, so one that does not end freezes nothing
// and is stopped by ending the worker, as on the website.
//
// The interpreters are fetched the way the website fetches them (Pyodide
// from jsDelivr at its pinned version, Go from danitex's own address), the
// first time a program is run, and then kept by the web view's cache. They
// are not put inside the app: Go alone is 14 MB.

import { WASM_FILE } from '../go/build';
import { WASM_EXEC } from '../go/wasmExec';
import { PYODIDE_VERSION, RUNNER } from '../python/runner';

export type CodeLanguage = 'python' | 'go';

// Text as a JavaScript string that is safe inside a <script> element: a
// "<" inside it (a program's "</script>", an HTML comment) would end the
// script early, so each is written as its escape.
const quoted = (text: string) => JSON.stringify(text).replace(/</g, '\\u003c');

// The worker here is made from text (a Blob), which makes it a classic
// worker, so Pyodide is loaded with importScripts from its classic build:
// the same version and the same files as the pyodide.mjs the website's
// module worker imports.
const pyodideIndex = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

/** The Python worker (web/src/complabs/python/pyWorker.ts, as a classic worker). */
export function pythonWorker(): string {
  return `
var ready = null;
function fetched(url) {
  return new Promise(function (resolve, reject) {
    try { importScripts(url); resolve(); } catch (e) { reject(e); }
  });
}
function load() {
  var url = ${quoted(`${pyodideIndex}pyodide.js`)};
  // A fetch over a poor connection can fail once and work the next time: it is tried again before giving up.
  return fetched(url).catch(function () {
    return new Promise(function (r) { setTimeout(r, 2000); }).then(function () { return fetched(url + '?again'); });
  }).then(function () {
    return self.loadPyodide({ indexURL: ${quoted(pyodideIndex)} });
  }).then(function (py) {
    py.runPython(${quoted(RUNNER)});
    return py;
  });
}
self.onmessage = function (e) {
  var id = e.data.id, job = e.data.job;
  ready = ready || load();
  ready.then(function (py) {
    var json = py.globals.get('__danitex_run')(job.code, job.stdin, py.toPy(job.calls));
    self.postMessage({ id: id, ok: true, run: JSON.parse(json) });
  }).catch(function (err) {
    ready = null;
    self.postMessage({ id: id, ok: false, why: String((err && err.message) || err) });
  });
};
`;
}

/** The Go worker (web/src/complabs/go/goWorker.ts, as a classic worker):
 * Go's own JavaScript half, then the interpreter fetched from `wasmURL`. */
export function goWorker(wasmURL: string): string {
  return `${WASM_EXEC}
var ready = null;
function load() {
  return fetch(${quoted(wasmURL)}).then(function (res) {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.arrayBuffer();
  }).then(function (bytes) {
    var go = new self.Go();
    return WebAssembly.instantiate(bytes, go.importObject).then(function (made) {
      // main sets self.danitexGo and then waits for jobs; it does not return.
      go.run(made.instance);
      if (!self.danitexGo) throw new Error('the Go program did not start');
      return self.danitexGo.run;
    });
  });
}
self.onmessage = function (e) {
  var id = e.data.id, job = e.data.job;
  ready = ready || load();
  ready.then(function (run) {
    self.postMessage({ id: id, ok: true, run: JSON.parse(run(JSON.stringify(job))) });
  }).catch(function (err) {
    ready = null;
    self.postMessage({ id: id, ok: false, why: String((err && err.message) || err) });
  });
};
`;
}

/** Where the Go interpreter is fetched from: danitex's own address, as on
 * the website (web/public/golab, named by its hash). */
export const goWasmURL = (origin: string) => `${origin}/golab/${WASM_FILE}`;

/** The page for one language. The app calls window.danitexCode with
 * { run: { id, job } } or { stop: true }; the page answers through
 * window.ReactNativeWebView.postMessage with a JSON { reply } (the
 * worker's own answer) or { error } (the worker itself failed). */
export function runnerPage(lang: CodeLanguage, origin: string): string {
  const worker = lang === 'python' ? pythonWorker() : goWorker(goWasmURL(origin));
  return `<!doctype html><html><head><meta charset="utf-8"><title>danitex ${lang}</title></head><body><script>
(function () {
  var source = ${quoted(worker)};
  var worker = null;
  function say(message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); }
  window.danitexCode = function (message) {
    if (message.stop) {
      if (worker) { worker.terminate(); worker = null; }
      return;
    }
    if (!worker) {
      worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
      worker.onmessage = function (e) { say({ reply: e.data }); };
      worker.onerror = function (e) { say({ error: (e && e.message) || '' }); };
    }
    worker.postMessage(message.run);
  };
})();
</script></body></html>`;
}
