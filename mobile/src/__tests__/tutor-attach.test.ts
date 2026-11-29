// What may go to the tutor as a picture, said before a byte is sent.
import { pictureType, refusal, sizeText } from "@/features/learn/tutorAttach";

const MB = 1 << 20;

test("pictures by their type, or their name when the phone gives none", () => {
  expect(pictureType({ name: "x", type: "image/jpeg" })).toBe("image/jpeg");
  expect(pictureType({ name: "page.PNG", type: "" })).toBe("image/png");
  expect(pictureType({ name: "notes.pdf", type: "application/pdf" })).toBeNull();
});

test("refusals in the server's words", () => {
  expect(refusal({ name: "a.jpg", type: "image/jpeg", size: 2 * MB }, 8 * MB)).toBeNull();
  expect(refusal({ name: "a.jpg", type: "image/jpeg", size: 9 * MB }, 8 * MB)).toBe("That picture is larger than the 8 MB this server takes");
  expect(refusal({ name: "a.jpg", type: "image/jpeg", size: 0 }, 8 * MB)).toBe("That file is empty");
  expect(refusal({ name: "a.heic", type: "image/heic", size: MB }, 8 * MB)).toMatch(/PNG, JPEG or WebP/);
});

test("sizes as people read them", () => {
  expect(sizeText(1500)).toBe("2 KB");
  expect(sizeText(3.25 * MB)).toBe("3.3 MB");
});
