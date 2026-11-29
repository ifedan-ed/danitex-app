// The School app's school: an address typed by hand, the brand from its
// colour, and where a notice's link opens.
import { brandFrom, luminance } from "@/lib/brand";
import { schoolHostFrom } from "@/lib/school";

test("a school's address, however it is typed", () => {
  expect(schoolHostFrom("kings")).toBe("kings.danitex.org");
  expect(schoolHostFrom("Kings.danitex.org")).toBe("kings.danitex.org");
  expect(schoolHostFrom("https://kings.danitex.org/results?x=1")).toBe("kings.danitex.org");
  // Not a school: another domain, danitex's own addresses, nonsense.
  expect(schoolHostFrom("kings.example.com")).toBeNull();
  expect(schoolHostFrom("app.danitex.org")).toBeNull();
  expect(schoolHostFrom("www")).toBeNull();
  expect(schoolHostFrom("-bad-.danitex.org")).toBeNull();
  expect(schoolHostFrom("")).toBeNull();
});

test("a school's colour gives readable buttons", () => {
  expect(brandFrom("#1d4ed8").onPrimary).toBe("#ffffff");
  // A pale yellow takes dark text.
  expect(brandFrom("#fde047").onPrimary).not.toBe("#ffffff");
  // Nothing usable: danitex's own green.
  expect(brandFrom("blue").primary).toBe("#1f6b4f");
  expect(luminance("#ffffff")).toBeCloseTo(1);
});
