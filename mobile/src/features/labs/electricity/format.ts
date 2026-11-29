// Numbers with thousands commas, as the website writes them with
// toLocaleString('en-NG'). Done by hand here: a phone's JavaScript engine
// (Hermes) may ship without the full locale data, and a bill or a working
// line must read the same on every phone and in the tests.
export function grouped(n: number, maxFraction = 0): string {
  const sign = n < 0 ? "-" : "";
  const fixed = Math.abs(n).toFixed(maxFraction);
  const [whole = "0", frac = ""] = fixed.split(".");
  const kept = frac.replace(/0+$/, "");
  return `${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${kept ? `.${kept}` : ""}`;
}
