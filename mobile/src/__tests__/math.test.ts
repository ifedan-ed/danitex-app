// Maths as the website reads it (web/src/math/render.ts) and as MathJax
// draws it on the phone.
import { isPlain, parseBlocks, parseInline } from "@/lib/math/parse";
import { drawTex, EX_PER_EM } from "@/lib/math/tex";

test("dollars are maths only by Pandoc's rule", () => {
  expect(parseInline("costs $5 and $10")).toEqual([{ t: "text", s: "costs $5 and $10" }]);
  expect(parseInline("what is $3^2$?")).toEqual([{ t: "text", s: "what is " }, { t: "math", tex: "3^2" }, { t: "text", s: "?" }]);
  expect(parseInline("a \\$ sign")).toEqual([{ t: "text", s: "a $ sign" }]);
  expect(parseInline("`$x$` is code")[0]).toEqual({ t: "code", s: "$x$" });
  expect(parseInline("\\(x+1\\)")).toEqual([{ t: "math", tex: "x+1" }]);
});

test("bold and italic", () => {
  expect(parseInline("**Lagos** is *big*")).toEqual([
    { t: "text", s: "Lagos", bold: true }, { t: "text", s: " is " }, { t: "text", s: "big", italic: true },
  ]);
});

test("blocks: paragraphs, lists, headings and display maths", () => {
  const b = parseBlocks("## Work\nFirst line\nsame paragraph\n\n- one\n- two $x$\n\n$$\\frac{a}{b}$$\nafter");
  expect(b.map((x) => x.t)).toEqual(["heading", "para", "item", "item", "display", "para"]);
  expect(b[4]).toEqual({ t: "display", tex: "\\frac{a}{b}" });
});

test("plain text needs no layout", () => {
  expect(isPlain("Lagos")).toBe(true);
  expect(isPlain("12 m/s")).toBe(true);
  expect(isPlain("$x$")).toBe(false);
});

test("MathJax draws a fraction as SVG in ex", () => {
  const d = drawTex("\\frac{1}{2}");
  expect(d.error).toBeUndefined();
  expect(d.xml.startsWith("<svg")).toBe(true);
  expect(d.width).toBeGreaterThan(0);
  expect(d.valign).toBeLessThan(0);
  expect(drawTex("\\ce{H2O}").error).toBeUndefined();
});

test("unreadable TeX is said, not drawn blank", () => {
  expect(drawTex("\\frac{1}{").error).toBeTruthy();
});

// The website sets maths at 1.08 em of its words (KaTeX, web/src/theme/
// legacy.css); the phone drew it a size smaller, so a fraction in an answer
// option was hard to read (APK test, 2026-11-17). A digit drawn at the
// text's size must stand as tall as the text's capitals (Roboto 0.711 em,
// within the half point MathJax's box adds), as it does beside the
// website's Inter, and never grow past a size up.
test("maths stands as tall as its words, as on the website", () => {
  const size = 16;
  const digit = drawTex("2");
  const tall = (digit.height + digit.valign) * size * EX_PER_EM;
  expect(tall).toBeGreaterThanOrEqual(0.711 * size - 0.5);
  expect(tall).toBeLessThanOrEqual(0.8 * size);
});
