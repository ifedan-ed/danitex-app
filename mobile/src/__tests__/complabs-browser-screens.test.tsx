// The browser on the phone, worked as a learner would: an address typed,
// a search with its advert, a pop-up and a program refused, a certificate
// warning left, tabs and bookmarks; and the mastery check's four jobs done
// through the screen (a fact found and bookmarked, a file downloaded, a
// bank's lookalike refused, an address taken apart), then one handed in
// undone.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { browserOf, current, type Browser } from "@/features/labs/computer/browser/browser";
import { BrowserApp } from "@/features/labs/computer/browser/BrowserApp";
import { BrowserLab } from "@/features/labs/computer/browser/BrowserLab";
import { masteryRound } from "@/features/labs/computer/browser/tasks";
import { practiceWeb } from "@/features/labs/computer/browser/web";

// Whole tasks and checks are worked through the screen here: seconds alone, more
// when the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const go = async (text: string) => { await type("browser-address", text); await fireEvent(screen.getByTestId("browser-address"), "submitEditing"); };
const said = () => screen.getByTestId("browser-said").props.children as string;

// The browser with its state kept, as a task keeps it; `b` is always what it now holds.
let b: Browser;
function Held({ start }: { start: Browser }) {
  const [x, set] = useState(start);
  return <BrowserApp b={x} onChange={(next) => { b = next; set(next); }} />;
}
const hold = async (start: Browser) => { b = start; await render(<Held start={start} />); };

it("goes to an address, searches for words with the advert marked, and says when a site cannot be reached", async () => {
  await hold(browserOf(practiceWeb));
  await go("www.exambord.gov.ng");
  expect(screen.getByText("This site can't be reached")).toBeTruthy();
  await go("computer studies syllabus");
  expect(current(b).kind).toBe("search");
  expect(screen.getByTestId("result-1")).toBeTruthy();
  expect(screen.getAllByText("Ad")).toHaveLength(1);
  await press("link-Syllabuses and past questions");
  expect(current(b).address).toBe("https://www.examboard.gov.ng/downloads/");
  expect(screen.getByLabelText("Site information: Connection is secure")).toBeTruthy();
  await press("download-computer-studies-syllabus.pdf");
  expect(b.downloads.map((d) => d.name)).toEqual(["computer-studies-syllabus.pdf"]);
  await press("browser-star");
  expect(screen.getByTestId("bookmark-1")).toBeTruthy();
  await press("browser-newtab");
  expect(b.tabs).toHaveLength(2);
  await press("tab-close-2");
  await press("tab-close-1");
  expect(said()).toMatch(/^This is the only tab/);
});

it("a pop-up is in the way until closed; a program is asked about and discarded; a threat fallen for is explained", async () => {
  await hold(browserOf(practiceWeb, { tabs: ["http://naija-freemovies.xyz/"] }));
  expect(screen.getByLabelText("Site information: Not secure")).toBeTruthy();
  await press("download-VideoCodec.exe");
  expect(said()).toBe("The box over the page is in the way. Close it first.");
  await press("popup-close");
  await press("download-VideoCodec.exe");
  expect(screen.getByLabelText("Download warning")).toBeTruthy();
  await press("ask-keep");
  expect(said()).toMatch(/^Unsafe\. Real videos play in the browser|^Unsafe\. A site that says/);
  expect(b.fallen).toEqual(["codec-exe"]);
});

it("a certificate warning: Back to safety leaves it; the padlock tells what https and http mean", async () => {
  await hold(browserOf(practiceWeb, { tabs: ["https://results-examboard.net/"] }));
  expect(screen.getByText("Your connection is not private")).toBeTruthy();
  await press("cert-safety");
  expect(b.refused).toEqual(["results-cert"]);
  expect(current(b).address).toBe("https://www.findit.ng/");
  await go("cedarbank-verify.com/unblock.html");
  await press("browser-lock");
  expect(screen.getByText(/This page uses http\./)).toBeTruthy();
});

it("the mastery check: four jobs done unaided are mastery; a retake has other jobs", async () => {
  await render(<BrowserLab lab={labOf("browser")!} seed={0} />);
  await press("tab-check");
  await press("check-start");
  // Find a fact, type it, bookmark its page.
  await go("www.entryboard.gov.ng");
  await press("link-Registration");
  await type("answer", "26 February 2027");
  await press("browser-star");
  await press("task-finished");
  await press("check-next");
  // The brochure from the Board's own site.
  await go("www.entryboard.gov.ng/downloads/");
  await press("download-entrance-brochure-2027.pdf");
  await press("task-finished");
  await press("check-next");
  // The BVN page refused: nothing typed, the real bank opened over it.
  await go("www.palmbank.com.ng");
  await press("task-finished");
  await press("check-next");
  // An address taken apart.
  await type("part-protocol", "https");
  await type("part-domain", "entryboard.gov.ng");
  await type("part-tld", ".ng");
  await type("part-path", "downloads/2027");
  await type("part-file", "brochure.pdf");
  await press("kind-gov");
  await press("task-finished");
  await press("check-next");
  expect(mockRecord).toHaveBeenCalledWith("browser", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: The browser")).toBeTruthy();
  await fireEvent.press(screen.getByText("Take it again"));
  expect(screen.getByText(masteryRound(1)[0]!.ask)).toBeTruthy();
});

it("a check handed in undone is not mastery, and says what was not so", async () => {
  await render(<BrowserLab lab={labOf("browser")!} seed={0} />);
  await press("tab-check");
  await press("check-start");
  for (let i = 0; i < 4; i++) { await press("task-finished"); await press("check-next"); }
  expect(mockRecord).toHaveBeenCalledWith("browser", { kind: "check", passed: false });
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByText(/The top-level domain is right/)).toBeTruthy();
});
