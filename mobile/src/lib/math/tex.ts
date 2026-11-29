// TeX drawn as SVG by MathJax, on the phone itself: no web view, no
// network, so maths shows in an offline question pack as it does online.
// Each formula is drawn once and kept (CACHE_SIZE), since a question list
// draws the same options again as it scrolls.
//
// MathJax's SVG output sizes in ex; the app turns that into points from the
// font size of the text around it (EX_PER_EM), so maths is sized by its
// words, as on the website.
import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import "mathjax-full/js/input/tex/base/BaseConfiguration.js";
import "mathjax-full/js/input/tex/ams/AmsConfiguration.js";
import "mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js";
import "mathjax-full/js/input/tex/noundefined/NoUndefinedConfiguration.js";
import "mathjax-full/js/input/tex/textmacros/TextMacrosConfiguration.js";
import "mathjax-full/js/input/tex/mhchem/MhchemConfiguration.js";

/** Points of one MathJax ex per point of the surrounding text's size.
 *
 * MathJax's SVG gives sizes in ex of its TeX font, whose x-height is 0.442
 * of its em. The phone used 0.431 (the x-height alone), which drew the
 * TeX em at 0.975 of the text's em. TeX letters are small for their em (a
 * TeX digit is 0.644 em tall, a Roboto capital 0.711), so maths came out
 * visibly smaller than its words: "2a" and a fraction's figures in an
 * answer option read a size down (Prep APK test, 2026-11-17).
 *
 * The website draws the same TeX with KaTeX at 1.08 em of its text
 * (web/src/theme/legacy.css, `.mathtext .katex`), beside Inter. To look the
 * same beside the phone's Roboto, whose capitals are a little shorter
 * (0.711 against Inter's 0.727 em), the TeX em here is
 * 1.08 x 0.711 / 0.727 = 1.056 em of the text, which in MathJax's ex is
 * 0.442 x 1.056 = 0.467. Every formula takes it (inline, display, options,
 * lessons), as every one on the website takes the 1.08. */
export const EX_PER_EM = 0.467;
const CACHE_SIZE = 400;

export type Drawn = { xml: string; width: number; height: number; valign: number; error?: string };

let doc: ReturnType<typeof mathjax.document> | null = null;
let adaptor: ReturnType<typeof liteAdaptor> | null = null;

function engine() {
  if (!doc) {
    adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    doc = mathjax.document("", {
      // mhchem for chemistry (\ce{H2O}), textmacros for \text with accents.
      InputJax: new TeX({ packages: ["base", "ams", "newcommand", "noundefined", "textmacros", "mhchem"] }),
      // Paths inline in each SVG (no shared <defs>): each formula stands alone.
      OutputJax: new SVG({ fontCache: "none" }),
    });
  }
  return { doc, adaptor: adaptor! };
}

const cache = new Map<string, Drawn>();

const num = (s: string | null | undefined) => (s ? parseFloat(s) : 0);

/** The SVG for one formula, in ex: width, height and how far below the
 * line it reaches (valign, negative for below). */
export function drawTex(tex: string, display = false): Drawn {
  const key = `${display ? "D" : "I"}${tex}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { doc: d, adaptor: a } = engine();
  let out: Drawn;
  try {
    const node = d.convert(tex, { display });
    const svg = a.firstChild(node) as never;
    const style = String(a.getAttribute(svg, "style") || "");
    const valign = num(/vertical-align:\s*(-?[\d.]+)ex/.exec(style)?.[1]);
    const width = num(a.getAttribute(svg, "width"));
    const height = num(a.getAttribute(svg, "height"));
    // MathJax marks TeX it could not read with <g data-mjx-error>.
    const html = a.outerHTML(svg);
    const error = /data-mjx-error="([^"]*)"/.exec(html)?.[1];
    out = { xml: html, width, height, valign, ...(error ? { error } : {}) };
  } catch (e) {
    out = { xml: "", width: 0, height: 0, valign: 0, error: (e as Error).message };
  }
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  cache.set(key, out);
  return out;
}
