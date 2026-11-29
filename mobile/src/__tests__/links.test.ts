// Links in lessons, help articles and posts: read from the text, then
// opened in the app when it has the page, otherwise in the browser sheet.
import { appRouteForLink } from "@/lib/links";
import { parseInline } from "@/lib/math/parse";

const APP = "https://app.danitex.org";
const KINGS = "https://kings.danitex.org";

test("Markdown links and bare addresses are links; pictures and maths are not", () => {
  expect(parseInline("See [the next lesson](/learn/lessons/12).")).toEqual([
    { t: "text", s: "See " }, { t: "link", s: "the next lesson", href: "/learn/lessons/12" }, { t: "text", s: "." },
  ]);
  expect(parseInline("Read https://www.waecdirect.org/results. Then")).toEqual([
    { t: "text", s: "Read " }, { t: "link", s: "https://www.waecdirect.org/results", href: "https://www.waecdirect.org/results" }, { t: "text", s: ". Then" },
  ]);
  expect(parseInline("![a pie](x.png)")[0]).toEqual({ t: "text", s: "![a pie](x.png)" });
  expect(parseInline("$[a, b]$ and [x]")).toEqual([{ t: "math", tex: "[a, b]" }, { t: "text", s: " and [x]" }]);
});

test("danitex pages the app has open in the app", () => {
  expect(appRouteForLink("/learn/lessons/12", APP, "prep")).toEqual({ kind: "app", route: "/learn/lesson/12" });
  expect(appRouteForLink("https://danitex.org/schools/help/fees-proof", APP, "prep")).toEqual({ kind: "app", route: "/help/article/fees-proof" });
  expect(appRouteForLink("https://app.danitex.org/forums/t/7", APP, "prep")).toEqual({ kind: "app", route: "/forums/thread/7" });
  expect(appRouteForLink("/forums/groups/3", APP, "prep")).toEqual({ kind: "app", route: "/forums/group/3" });
  expect(appRouteForLink("/prep/sessions/4/review", APP, "prep")).toEqual({ kind: "app", route: "/prep/review/4" });
  expect(appRouteForLink("/library/physics/read/2", APP, "prep")).toEqual({ kind: "app", route: "/learn/book/physics/2" });
  expect(appRouteForLink("/results", KINGS, "school")).toEqual({ kind: "app", route: "/results" });
  expect(appRouteForLink("https://kings.danitex.org/pay/AbC", KINGS, "school")).toEqual({ kind: "app", route: "/school/fees/AbC" });
});

test("the virtual labs, scholarships and mentoring open in Prep", () => {
  expect(appRouteForLink("/learn/labs", APP, "prep")).toEqual({ kind: "app", route: "/learn/labs" });
  expect(appRouteForLink("/learn/labs/sessions/9", APP, "prep")).toEqual({ kind: "app", route: "/prep/session/9" });
  expect(appRouteForLink("/learn/photosynthesis/light-stage", APP, "prep")).toEqual({ kind: "app", route: "/learn/labs/photosynthesis/light-stage" });
  expect(appRouteForLink("/learn/electricity/ohm", APP, "prep")).toEqual({ kind: "app", route: "/learn/labs/electricity/ohm" });
  expect(appRouteForLink("/learn/computer-labs/gates", APP, "prep")).toEqual({ kind: "app", route: "/learn/labs/computer/gates" });
  expect(appRouteForLink("/learn/atlas/circulatory", APP, "prep")).toEqual({ kind: "app", route: "/learn/atlas/circulatory" });
  expect(appRouteForLink("/s/acme/stem-2027/winners", APP, "prep")).toEqual({ kind: "app", route: "/scholarships/acme/stem-2027/winners" });
  expect(appRouteForLink("/mentoring/meetings/4", APP, "prep")).toEqual({ kind: "app", route: "/mentoring/meeting/4" });
  expect(appRouteForLink("/learn/labs/sessions/9/result", APP, "prep")).toEqual({ kind: "app", route: "/prep/result/9" });
  expect(appRouteForLink("/learn/labs/sessions/9/review", APP, "prep")).toEqual({ kind: "app", route: "/prep/review/9" });
  expect(appRouteForLink("/library/things-fall-apart/read", APP, "prep")).toEqual({ kind: "app", route: "/learn/book/things-fall-apart" });
  expect(appRouteForLink("/learn/atlas", APP, "school")?.kind).toBe("web");
});

test("CBT and SAT papers, and an organisation's page, open in Prep", () => {
  expect(appRouteForLink("/prep/cbt/31", APP, "prep")).toEqual({ kind: "app", route: "/prep/session/31" });
  expect(appRouteForLink("/prep/cbt/31/result", APP, "prep")).toEqual({ kind: "app", route: "/prep/result/31" });
  expect(appRouteForLink("/prep/cbt", APP, "prep")).toEqual({ kind: "app", route: "/prep/cbt" });
  expect(appRouteForLink("/prep/sat", APP, "prep")).toEqual({ kind: "app", route: "/prep/sat" });
  expect(appRouteForLink("https://app.danitex.org/prep/sat/5", APP, "prep")).toEqual({ kind: "app", route: "/prep/sat/5" });
  expect(appRouteForLink("/prep/sat/5/result", APP, "prep")).toEqual({ kind: "app", route: "/prep/sat/5/result" });
  expect(appRouteForLink("/s/acme", APP, "prep")).toEqual({ kind: "app", route: "/scholarships/acme" });
  expect(appRouteForLink("/s/acme/stem-2027", APP, "prep")).toEqual({ kind: "app", route: "/scholarships/acme/stem-2027" });
  // danitex's own scholarships' older address is its programme page.
  expect(appRouteForLink("/scholarships/merit-2027", APP, "prep")).toEqual({ kind: "app", route: "/scholarships/danitex/merit-2027" });
  expect(appRouteForLink("/scholarships/sit", APP, "prep")).toEqual({ kind: "app", route: "/scholarships/sit" });
  expect(appRouteForLink("/prep/sat/5", KINGS, "school")?.kind).toBe("web");
});

test("everything else opens in the browser, or the phone's own apps", () => {
  // A page the app has no screen for.
  expect(appRouteForLink("/platform", APP, "prep")).toEqual({ kind: "web", url: "https://app.danitex.org/platform" });
  // Another school's results are not this school's screen.
  expect(appRouteForLink("https://queens.danitex.org/results", KINGS, "school")?.kind).toBe("web");
  // Prep's pages are not in the School app.
  expect(appRouteForLink("https://app.danitex.org/learn/lessons/3", KINGS, "school")?.kind).toBe("web");
  // The help centre is in both.
  expect(appRouteForLink("https://danitex.org/schools/help/x", KINGS, "school")).toEqual({ kind: "app", route: "/help/article/x" });
  expect(appRouteForLink("https://www.waecdirect.org", APP, "prep")?.kind).toBe("web");
  expect(appRouteForLink("mailto:help@danitex.org", APP, "prep")).toEqual({ kind: "os", url: "mailto:help@danitex.org" });
  expect(appRouteForLink("javascript:alert(1)", APP, "prep")).toBeNull();
});
