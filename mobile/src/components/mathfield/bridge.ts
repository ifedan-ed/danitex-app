// The messages between a maths field (MathField.tsx) and the MathLive page
// inside its web view (page.ts), and the one object that keeps the two in
// step. No React here, so the tests hold every rule of it.
//
// What a field holds is LaTeX, both ways. What that LaTeX means is the
// caller's business: the calculator reads it into its line language with
// the website's own reader (web/src/calc/latex.ts, fromLatex), so a line
// typed on the phone is the line the website would have read.

/** What the page says. */
export type FromPage =
  | { t: "ready" }
  // The page has drawn what it was given before "ready" (its answer to
  // "show"): from here on it may be seen, with no frame of an empty field.
  | { t: "shown" }
  | { t: "input"; latex: string }
  | { t: "focus" }
  | { t: "blur" }
  // Return from a physical keyboard (the app's own keys call onEnter directly).
  | { t: "enter" }
  // The field's own height in CSS pixels (points on the phone), for the
  // web view to be made exactly that tall: it never scrolls inside.
  | { t: "height"; h: number };

/** MathLive commands the app's keys use, and nothing else. */
export type FieldCommand = "deleteBackward" | "moveToPreviousChar" | "moveToNextChar";

/** What the app says to the page. */
export type ToPage =
  | { t: "set"; latex: string }
  // Typed as from a keyboard, so the shortcuts work (s, i, n becomes \sin)
  // and a bracket closes itself.
  | { t: "type"; text: string }
  // A template, MathLive's: #@ is what comes before the caret, #? a box to fill.
  | { t: "insert"; latex: string }
  | { t: "command"; name: FieldCommand }
  | { t: "focus" }
  | { t: "blur" }
  | { t: "attrs"; label: string; placeholder: string; dim: boolean }
  // Answer "shown" once what came before is drawn.
  | { t: "show" };

const commands = new Set<string>(["deleteBackward", "moveToPreviousChar", "moveToNextChar"]);

/** The page's message (a JSON string), or null for anything else: a web
 * view also hears whatever a page script posts, so nothing is trusted that
 * does not have the shape. */
export function readFromPage(data: string): FromPage | null {
  let m: unknown;
  try { m = JSON.parse(data); } catch { return null; }
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case "ready": case "shown": case "focus": case "blur": case "enter": return { t: o.t };
    case "input": return typeof o.latex === "string" ? { t: "input", latex: o.latex } : null;
    case "height": return typeof o.h === "number" && Number.isFinite(o.h) && o.h > 0 ? { t: "height", h: Math.ceil(o.h) } : null;
  }
  return null;
}

/** The JavaScript that hands the page a message. A "<" is written as its
 * escape so no LaTeX can end the script it is injected as; the trailing
 * true is what iOS's injectJavaScript wants back. */
export function scriptFor(m: ToPage): string {
  if (m.t === "command" && !commands.has(m.name)) throw new Error(`not a field command: ${m.name}`);
  return `window.danitexMath(${JSON.stringify(m).replace(/</g, "\\u003c")});true;`;
}

export type FieldEvents = {
  // The page shows the value and may be seen.
  shown: () => void;
  input: (latex: string) => void;
  focus: () => void;
  blur: () => void;
  enter: () => void;
  height: (h: number) => void;
};

/** One field's side of the wire. `send` hands the page a message (the
 * phone injects scriptFor's script; the web build calls the frame). Messages given before the page is ready
 * wait for it (a web view loads in its own time). What the field shows is
 * remembered, so the caller can hand its value on every render: the same
 * value is not sent back, which would reset the field under the caret
 * while it is typed in, and only a change from outside (a slider moved)
 * replaces it. */
export class FieldBridge {
  private ready = false;
  private waiting: ToPage[] = [];
  // The LaTeX the field shows: last sent, or last typed.
  private value: string | null = null;
  private attrs = "";

  constructor(private send: (m: ToPage) => void, private on: FieldEvents) {}

  /** A message from the page (WebView onMessage's data). */
  heard(data: string): void {
    const m = readFromPage(data);
    if (!m) return;
    switch (m.t) {
      case "ready": {
        this.ready = true;
        const held = this.waiting;
        this.waiting = [];
        held.forEach((m) => this.send(m));
        this.send({ t: "show" });
        return;
      }
      case "input":
        this.value = m.latex;
        this.on.input(m.latex);
        return;
      case "height": this.on.height(m.h); return;
      default: this.on[m.t]();
    }
  }

  /** Show `latex`, unless the field shows it already. */
  show(latex: string): void {
    if (latex === this.value) return;
    this.value = latex;
    this.say({ t: "set", latex });
  }

  /** The field's accessible name, placeholder and dimming, sent only on a change. */
  label(label: string, placeholder: string, dim: boolean): void {
    const key = JSON.stringify([label, placeholder, dim]);
    if (key === this.attrs) return;
    this.attrs = key;
    this.say({ t: "attrs", label, placeholder, dim });
  }

  say(m: ToPage): void {
    if (this.ready) this.send(m); else this.waiting.push(m);
  }

  /** The page went (its process killed to save memory) and is being made
   * again: nothing it had is kept, so the value and labels go again. */
  reset(): void {
    this.ready = false;
    this.waiting = [];
    this.value = null;
    this.attrs = "";
  }
}
