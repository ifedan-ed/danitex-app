// Thousands commas by hand (the website uses toLocaleString('en-NG'), which a
// phone's engine may lack): the same text on every phone.
import { naira } from "@/features/labs/electricity/bill";
import { grouped } from "@/features/labs/electricity/format";
import { fmt } from "@/features/labs/electricity/questions";

test("groups thousands and keeps only the decimals there are", () => {
  expect(grouped(0)).toBe("0");
  expect(grouped(999)).toBe("999");
  expect(grouped(1000)).toBe("1,000");
  expect(grouped(3600000)).toBe("3,600,000");
  expect(grouped(-12345)).toBe("-12,345");
  expect(grouped(1234.5, 2)).toBe("1,234.5");
  expect(grouped(1234.567, 2)).toBe("1,234.57");
  expect(grouped(12.0, 2)).toBe("12");
});

test("the bill and the working read as on the website", () => {
  expect(naira(10850)).toBe("₦10,850");
  expect(naira(70)).toBe("₦70");
  expect(fmt(18000)).toBe("18,000");
  expect(fmt(0.0864)).toBe("0.0864");
});
