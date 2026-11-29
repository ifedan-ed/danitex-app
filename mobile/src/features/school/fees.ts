// School fees as a parent sees them (docs/fees.md). Money is kept in kobo
// by the API, as whole numbers, so nothing here ever adds naira in floating
// point; it is only written out as naira for people. danitex takes no money:
// the parent pays the school as the invoice says, then sends the proof.
import type { FeeMine } from "@/api/school";

/** "₦85,000" or "₦85,000.50" from kobo. */
export function naira(kobo: number): string {
  const neg = kobo < 0;
  const k = Math.abs(Math.round(kobo));
  const whole = Math.floor(k / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const part = k % 100;
  return `${neg ? "-" : ""}₦${whole}${part ? `.${String(part).padStart(2, "0")}` : ""}`;
}

/** Kobo from naira as a parent types it ("50,000" or "50000.5"); null when
 * it is not an amount. */
export function koboFrom(typed: string): number | null {
  const t = typed.replace(/[₦,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [w, d = ""] = t.split(".");
  return Number(w) * 100 + Number(d.padEnd(2, "0"));
}

export const feeStatusLabel: Record<FeeMine["status"], string> = { unpaid: "Unpaid", part_paid: "Part paid", paid: "Paid", cancelled: "Cancelled" };
export const feeStatusTone: Record<FeeMine["status"], "danger" | "warn" | "ok" | "neutral"> = { unpaid: "danger", part_paid: "warn", paid: "ok", cancelled: "neutral" };

export const methodLabel: Record<string, string> = { bank_transfer: "Bank transfer", cash: "Cash", pos: "POS", online: "Online", other: "Other" };
export const proofStatusLabel: Record<string, string> = { waiting: "Waiting for the school", confirmed: "Confirmed", declined: "Declined" };

/** What the family still owes across invoices that are open (not paid,
 * not cancelled), for the top of the fees screen. */
export function totalOwed(list: readonly FeeMine[]): number {
  return list.filter((i) => i.status === "unpaid" || i.status === "part_paid").reduce((n, i) => n + i.balance_kobo, 0);
}

/** Overdue: still owing after its due day (YYYY-MM-DD, compared as text). */
export function isOverdue(i: Pick<FeeMine, "status" | "due_on">, today: string): boolean {
  return (i.status === "unpaid" || i.status === "part_paid") && !!i.due_on && i.due_on < today;
}

/** A proof's amount: required, more than nothing, and not more than is
 * owed (the school would only have to decline it). */
export function proofProblem(kobo: number | null, balance: number): string | null {
  if (kobo === null) return "Type the amount you paid, e.g. 50000.";
  if (kobo <= 0) return "The amount must be more than nothing.";
  if (kobo > balance) return `That is more than the ${naira(balance)} still owed.`;
  return null;
}

/** The bank account numbers in a school's payment instructions: Nigerian
 * account numbers (NUBAN) are ten digits, written whole or in groups
 * ("1012345678", "101 234 5678"). Each gets a Copy button, so a parent
 * pastes it into their bank's app rather than retyping it. */
export function accountNumbersIn(text: string): string[] {
  const found: string[] = [];
  for (const m of String(text).matchAll(/(?<!\d)(\d[\d -]{8,14}\d)(?!\d)/g)) {
    const digits = m[1].replace(/[ -]/g, "");
    if (digits.length === 10 && !found.includes(digits)) found.push(digits);
  }
  return found;
}
