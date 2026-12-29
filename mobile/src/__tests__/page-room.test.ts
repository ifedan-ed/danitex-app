import { PAGE_MAX, pageRoom } from "@/lib/page";

describe("pageRoom", () => {
  it("gives a phone, closed or folded open, its whole width", () => {
    for (const w of [320, 393, 466, 669, PAGE_MAX]) expect(pageRoom(w)).toEqual({ width: w, side: 0 });
  });
  it("keeps a wider screen's page in the middle", () => {
    expect(pageRoom(951)).toEqual({ width: PAGE_MAX, side: 115 });
    expect(pageRoom(1024)).toEqual({ width: PAGE_MAX, side: 152 });
  });
});
