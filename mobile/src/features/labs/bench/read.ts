// Copied from web/src/prep/practical.ts readNumber; keep the two in step.
// A number as a learner types it into a table: the minus sign a phone's
// keyboard may give (−) and spaces are allowed; anything else is not a number.
export function readNumber(s: string): number | null {
  const t = s.trim().replace(/−/g, '-').replace(/\s+/g, '');
  if (t === '' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}
