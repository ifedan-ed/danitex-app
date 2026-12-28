// The school's own library (docs/school-library.md), its small rules: pure,
// so the tests hold them. The e-books danitex publishes are another thing.
import type { SchoolBookLoan } from "@/api/school";
import { naira } from "./fees";

/** The date so many days after one (YYYY-MM-DD). */
export function inDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Where a loan is, for its badge. */
export function loanBadge(l: Pick<SchoolBookLoan, "status" | "days_late">): [string, "neutral" | "danger" | "info"] {
  if (l.status === "returned") return ["Returned", "neutral"];
  if (l.status === "lost") return ["Lost", "danger"];
  return l.days_late > 0 ? [`${l.days_late} ${l.days_late === 1 ? "day" : "days"} late`, "danger"] : ["Out", "info"];
}

/** A loan's fine in words; "" when it has none. */
export function fineText(l: Pick<SchoolBookLoan, "fine_kobo" | "fine_status">): string {
  if (!l.fine_kobo) return "";
  return `Fine ${naira(l.fine_kobo)} ${{ running: "so far", owed: "to pay", paid: "paid", waived: "waived", "": "" }[l.fine_status]}`.trim();
}

/** The barcodes on books: the ISBN's on the cover, and those schools print. */
export const BOOK_BARCODES = ["ean13", "ean8", "upc_a", "code128", "code39", "codabar", "itf14", "qr"] as const;
