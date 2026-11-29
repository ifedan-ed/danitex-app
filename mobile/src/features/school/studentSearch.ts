// What a student search sends: the words typed, with runs of spaces made
// one, or nothing until something is typed. Pure, for the tests.
export function searchTerm(typed: string): string {
  return typed.trim().split(/\s+/).filter(Boolean).join(" ").slice(0, 100);
}

/** Filters a list already on the phone (a house's students for the roll
 * call) by name or admission number, as the server's search does. */
export function matchesStudent(s: { name: string; admission_no: string }, typed: string): boolean {
  const term = searchTerm(typed).toLowerCase();
  if (!term) return true;
  const name = s.name.toLowerCase();
  // Either order: "ada okafor" finds "Okafor Ada".
  return s.admission_no.toLowerCase().includes(term) || name.includes(term) || term.split(" ").every((w) => name.includes(w));
}
