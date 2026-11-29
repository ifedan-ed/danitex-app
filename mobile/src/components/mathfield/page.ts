// The page inside a maths field's web view: MathLive (bundle.ts, carried in
// the app, so nothing is fetched) and one field, on a transparent page the
// size of the field. The box around it (border, radius, focus and error
// colours) is drawn by the app (MathField.tsx), as every other input is, so
// the page holds only the maths, in the app's colours and size.
//
// MathLive's own on-screen keys are never shown: they can only draw inside
// this web view, which is one line tall. The app draws its own keys
// (features/calc/MathKeys.tsx) and sends what they type here (bridge.ts).
// The phone's keyboard never comes up either: MathLive's input is marked
// inputmode=none, so on a touch screen a tap puts the caret in the field
// and nothing slides up.
//
// The HTML depends only on the theme and the options, never on the value
// (sent after "ready"), so every field with the same look is given the
// same string and the warm-up view (MathWarm) loads exactly what a field will.

import { MATHLIVE_FONTS, MATHLIVE_JS } from "./bundle";

export type MathTheme = {
  text: string;
  // A hidden line's maths.
  muted: string;
  // The example an empty field shows: the app's placeholder colour, as
  // every other input's, so it reads as a hint and not as a line.
  placeholder: string;
  // The caret, and the box that marks what is still to be typed.
  primary: string;
  // Behind selected maths.
  selection: string;
  fontSize: number;
  // The app's scheme (lib/theme.ts useScheme), so the web view follows the
  // app and never darkens or lightens the page on its own.
  scheme: "light" | "dark";
};

export type PageOptions = {
  // Letters typed in a row that become a command (pi → π), MathLive's
  // inlineShortcuts; MathLive's own few hundred are replaced, not added to.
  shortcuts: Record<string, string>;
};

// MathLive's own line box (32 points at 16) already leaves room for a
// power or a root above the letters, so the page adds only the app's
// input padding at the sides, and a plain line fills the app's 34-point
// box (one point of border above and below) exactly as a text input does.
const PAD_X = 8;

/** How faint an empty field's example is drawn, on the page and in the
 * app's stand-in before it (MathField.tsx): with the placeholder colour,
 * clearly a hint and not a line (the website's calc.css has the same). */
export const HINT = 0.55;

// The page's own script, after MathLive. It speaks only through bridge.ts's
// messages: window.danitexMath for the app's, ReactNativeWebView.postMessage
// for its own.
const script = `
(function () {
  var cfg = window.danitexMathConfig;
  var post = function (m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  var ML = window.MathLive;
  // Nothing fetched: the fonts are in the page (bundle.ts), and no key clicks.
  ML.MathfieldElement.fontsDirectory = null;
  ML.MathfieldElement.soundsDirectory = null;
  var mf = new ML.MathfieldElement();
  // MathLive takes its options only once the field is in the page.
  document.body.appendChild(mf);
  mf.smartFence = true;
  mf.smartSuperscript = true;
  mf.inlineShortcuts = cfg.shortcuts;
  mf.popoverPolicy = 'off';
  mf.menuItems = [];
  // The app's keys stand in for MathLive's (see the top of page.ts).
  mf.mathVirtualKeyboardPolicy = 'manual';
  // A space is a thin space, which a line ignores: MathLive's own space
  // leaves the box the caret is in, as the website's field explains.
  mf.mathModeSpace = '\\\\,';
  // No switching to raw LaTeX, which a learner has no use for.
  mf.keybindings = mf.keybindings.filter(function (k) {
    return !(Array.isArray(k.command) && k.command[0] === 'switchMode' && k.command[1] === 'latex');
  });
  mf.addEventListener('input', function (e) {
    if (e.inputType === 'insertLineBreak') { post({ t: 'enter' }); return; }
    post({ t: 'input', latex: mf.value });
  });
  mf.addEventListener('focus', function () { post({ t: 'focus' }); });
  mf.addEventListener('blur', function () { post({ t: 'blur' }); });

  // The shortcuts for the app's keys. MathLive applies its shortcuts only
  // to a real keyboard's keys (a physical one still gets them), so the
  // letters the app's keys typed in a row are kept here, and when they end
  // in a shortcut (s, i, n) its letters are taken out and the command put
  // in their place (\\sin), as typing them would have done on the website.
  var names = Object.keys(cfg.shortcuts).sort(function (a, b) { return b.length - a.length; });
  var run = '';
  var typed = function (text) {
    mf.focus();
    mf.executeCommand(['typedText', text]);
    run = (run + text).slice(-8);
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      if (run.slice(-name.length) !== name) continue;
      for (var j = 0; j < name.length; j++) mf.executeCommand('deleteBackward');
      mf.insert(cfg.shortcuts[name], { format: 'latex', selectionMode: 'placeholder' });
      run = '';
      return;
    }
  };

  window.danitexMath = function (m) {
    // Anything but typing ends the run a shortcut is read from.
    if (m.t !== 'type') run = '';
    switch (m.t) {
      case 'set': mf.setValue(m.latex, { silenceNotifications: true }); break;
      case 'type': typed(m.text); return;
      case 'insert':
        mf.focus();
        mf.insert(m.latex, { format: 'latex', selectionMode: 'placeholder' });
        break;
      case 'command': mf.focus(); mf.executeCommand(m.name); break;
      case 'focus': mf.focus(); break;
      case 'blur': mf.blur(); break;
      case 'attrs':
        mf.setAttribute('aria-label', m.label);
        mf.placeholder = m.placeholder;
        document.body.className = m.dim ? 'dim' : '';
        break;
      // Two frames: the one the messages before it are drawn in, then one
      // after it, so the field is on screen before the app shows it.
      case 'show':
        requestAnimationFrame(function () { requestAnimationFrame(function () { post({ t: 'shown' }); }); });
        break;
    }
  };

  // The field's height, each time it changes (a fraction makes it taller),
  // for the app to size the web view to it.
  var last = 0;
  var measure = function () {
    var h = Math.ceil(mf.getBoundingClientRect().height);
    if (h > 0 && h !== last) { last = h; post({ t: 'height', h: h }); }
  };
  new ResizeObserver(measure).observe(mf);
  // Ready once the fonts are in, so the first height is the true one.
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
    measure();
    post({ t: 'ready' });
  });
})();
`;

/** The page for fields with this look. */
export function mathPage(theme: MathTheme, options: PageOptions): string {
  const t = theme;
  // Values written into CSS come from the app's own tokens; a colour or
  // number is all that is let through, so a theme cannot break the style.
  const colour = (c: string) => (/^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\))$/i.test(c) ? c : "currentColor");
  const size = Number.isFinite(t.fontSize) ? t.fontSize : 16;
  const css = `${MATHLIVE_FONTS}
:root{color-scheme:${t.scheme === "dark" ? "dark" : "light"}}
html,body{margin:0;padding:0;background:transparent;overflow:hidden;-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;
font-family:-apple-system,system-ui,Roboto,"Segoe UI",sans-serif}
math-field{display:block;box-sizing:border-box;width:100%;padding:0 ${PAD_X}px;border:0;border-radius:0;outline:0;
background:transparent;color:${colour(t.text)};font-size:${size}px;
--caret-color:${colour(t.primary)};--primary:${colour(t.primary)};--selection-background-color:${colour(t.selection)};--selection-color:${colour(t.text)};
--contains-highlight-background-color:transparent;--placeholder-color:${colour(t.placeholder)};--placeholder-opacity:${HINT};--smart-fence-opacity:.4}
math-field:focus,math-field:focus-within{outline:0}
math-field::part(virtual-keyboard-toggle),math-field::part(menu-toggle){display:none}
math-field::part(placeholder){opacity:${HINT};color:${colour(t.placeholder)}}
body.dim math-field{color:${colour(t.muted)}}`;
  // Config before the scripts; "<" escaped so no shortcut can end the script.
  const config = JSON.stringify({ shortcuts: options.shortcuts }).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>${css}</style></head><body>
<script>window.danitexMathConfig=${config};</script>
<script>${MATHLIVE_JS}</script>
<script>${script}</script>
</body></html>`;
}
