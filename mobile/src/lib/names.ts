// The name to greet somebody by: their first name, past any titles in front
// of it. Nigerian schools write names with their titles ("Mallam Haruna
// Danladi", "Alhaja Dr Kafayat Bello", "Engr. Chukwudi Obi"), and a
// greeting of "Good evening, Mallam" reads as a fault. One list for every
// greeting in both apps; the website keeps the same list (web/src/ui/Avatar.tsx).

/** Titles written before a name, lower case, without their full stop. Only
 * words that are not also given names: "Prince", "Eze" and "Igwe" are left
 * out because people are named that. */
const TITLES = new Set([
  "mr", "mrs", "ms", "miss", "master", "dr", "prof", "professor",
  "mallam", "malam", "mallama", "malama", "alhaji", "alh", "alhaja", "hajia", "hajiya",
  "chief", "pastor", "pst", "rev", "revd", "reverend", "evang", "evangelist", "apostle", "bishop",
  "deacon", "deaconess", "dcn", "elder", "fr", "sir", "dame",
  "engr", "eng", "barr", "barrister", "arc", "pharm", "hon", "honourable", "sen", "senator",
  "capt", "col", "gen", "maj", "lt", "sgt",
]);

/** Whether a word is a title ("Mrs.", "Engr", "(Dr)"). */
export function isTitle(word: string): boolean {
  return TITLES.has(word.toLowerCase().replace(/[.,()]/g, ""));
}

/** The first name to greet by, "" when there is none to use. A name that is
 * an email address (an account nobody named) is not a name to greet by. */
export function greetingName(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.some((w) => w.includes("@"))) return "";
  // Only the titles in front: "Grace Elder" is Grace, and a name of
  // nothing but titles greets nobody rather than "Good evening, Chief".
  const first = words.find((w) => !isTitle(w));
  return first ?? "";
}
