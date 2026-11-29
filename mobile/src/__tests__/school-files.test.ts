// What a parent or student may send the school, checked before it goes, and
// the account numbers a parent copies from the school's instructions.
import { fileProblem, MAX_FILE_BYTES, size } from "@/features/school/fileRules";
import { accountNumbersIn } from "@/features/school/fees";

test("PDFs and photos up to 8 MB, five to a piece of work", () => {
  expect(fileProblem({ type: "image/jpeg", size: 2_000_000 }, 0)).toBeNull();
  expect(fileProblem({ type: "application/pdf", size: null }, 4)).toBeNull();
  expect(fileProblem({ type: "image/jpeg", size: 1 }, 5)).toMatch(/At most 5/);
  expect(fileProblem({ type: "image/heic", size: 1 }, 0)).toMatch(/PDF or a photo/);
  expect(fileProblem({ type: "image/png", size: MAX_FILE_BYTES + 1 }, 0)).toMatch(/8 MB/);
  expect(size(1_300_000)).toBe("1.2 MB");
  expect(size(200)).toBe("1 KB");
});

test("account numbers in a school's instructions", () => {
  expect(accountNumbersIn("Pay into Zenith Bank, account 1012345678. Reference: INV-000002")).toEqual(["1012345678"]);
  expect(accountNumbersIn("GTBank 012 345 6789 or Access 0698-765-432")).toEqual(["0123456789", "0698765432"]);
  // A phone number (11 digits) and a short code are not account numbers.
  expect(accountNumbersIn("Call 08030000123 or dial *737#")).toEqual([]);
});
