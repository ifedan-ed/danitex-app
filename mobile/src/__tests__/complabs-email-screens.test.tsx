// The mail program on the phone, worked as a learner would: a wrong
// address refused with its reason and put right; an attachment forgotten
// and then attached; a link pressed and held to see where it goes, then
// tapped; a report that must name a sign; and the mastery check worked
// through the screen to Mastered, and handed in untouched to Not yet.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { EmailLab } from "@/features/labs/computer/email/EmailLab";
import { fakeExamQuestions, fakeRestricted, debitAlert, dataPlan } from "@/features/labs/computer/email/inbox";
import { blank, mailbox, sentMessages, phishing, type Mailbox } from "@/features/labs/computer/email/mail";
import { MailApp } from "@/features/labs/computer/email/MailApp";
import { checkInbox } from "@/features/labs/computer/email/tasks";

// Whole tasks and checks are worked through the screen here: seconds alone, more
// when the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);

// The program with its state kept, as a task keeps it; `mb` is always what it now holds.
let mb: Mailbox;
function Held({ start, coach }: { start: Mailbox; coach?: boolean }) {
  const [m, set] = useState(start);
  return <MailApp mb={m} coach={coach} onChange={(next) => { mb = next; set(next); }} />;
}
const hold = (start: Mailbox, coach = true) => { mb = start; return render(<Held start={start} coach={coach} />); };
const said = () => screen.getByTestId("mail-said").props.children as string;

it("a wrong address is refused with what is wrong, and the message goes once it is put right", async () => {
  await hold(mailbox([], { compose: blank({ to: "chioma eze@postbox.ng, tunde.ade@postbox", subject: "Revision", body: "Saturday?" }) }));
  await press("mail-send");
  expect(screen.getByText(/"chioma eze@postbox.ng" has a space in it/)).toBeTruthy();
  expect(screen.getByText(/"tunde.ade@postbox" has no dot/)).toBeTruthy();
  expect(sentMessages(mb)).toHaveLength(0);
  await type("field-to", "chioma.eze@postbox.ng, tunde.ade@postbox.ng");
  await press("mail-send");
  expect(sentMessages(mb)[0]?.to).toEqual(["chioma.eze@postbox.ng", "tunde.ade@postbox.ng"]);
  expect(said()).toBe("Sent. It is in Sent.");
});

it("a message that speaks of an attachment and has none is held back; a file too big is refused with what to do", async () => {
  await hold(mailbox([]));
  await press("mail-compose");
  await type("field-to", "halima.yusuf@postbox.ng");
  await type("field-subject", "Biology notes");
  await type("field-body", "My notes are attached.");
  await press("mail-send");
  expect(screen.getByText("You wrote of an attachment, but nothing is attached.")).toBeTruthy();
  await press("go-back");
  await press("mail-attach");
  await press("file-video");
  expect(screen.getByText(/A message can carry at most 25 MB in all/)).toBeTruthy();
  await press("mail-attach");
  await press("file-bio-notes");
  await press("mail-send");
  expect(sentMessages(mb)[0]?.attachments.map((a) => a.doc)).toEqual(["bio-notes"]);
});

it("a link pressed and held shows where it really goes and is not followed; a tap follows it", async () => {
  await hold(mailbox([fakeExamQuestions, dataPlan]));
  await fireEvent.press(screen.getByLabelText(/^Mr Tunde Bello, SS2 exam questions/));
  expect(screen.getByTestId("mail-from").props.children).toBe("<t.bello@unitycolege.sch.ng>");
  await fireEvent(screen.getByTestId("link-0"), "longPress");
  expect(screen.getByTestId("mail-goes").props.children).toBe("Goes to: http://unitycollege-portal.com/signin");
  expect(mb.followed).toEqual([]);
  await press("link-0");
  expect(mb.followed).toEqual([phishing(mb)[0]?.id]);
  expect(screen.getByText("You followed the link. The page at http://unitycollege-portal.com/signin would now be open.")).toBeTruthy();
  expect(screen.getByText(/That message is phishing\./)).toBeTruthy();
});

it("a report must name a sign; practice says whether it was right", async () => {
  await hold(mailbox([fakeRestricted, debitAlert]));
  await fireEvent.press(screen.getByLabelText(/^Crestline Bank, Your account has been restricted/));
  await press("mail-report");
  await press("dialog-confirm");
  expect(screen.getByTestId("report-why").props.children).toBe("Choose at least one sign you saw in it.");
  await press("sign-sender");
  await press("dialog-confirm");
  expect(screen.getByText("Right: it is phishing.")).toBeTruthy();
  expect(phishing(mb)[0]).toMatchObject({ folder: "spam", reported: ["sender"] });
});

// Seed 1 draws the results to the Vice Principal, the library rules to pass on, and inbox 1.
it("the mastery check worked through the screen is mastery", async () => {
  await render(<EmailLab lab={labOf("email")!} seed={1} />);
  await press("tab-check");
  await press("check-start");
  await press("mail-compose");
  await type("field-to", "vp.academics@unitycollege.sch.ng");
  await type("field-cc", "f.adeyemi@unitycollege.sch.ng");
  await type("field-subject", "SS2B Term 1 results");
  await type("field-body", "Sir, the results are attached.");
  await press("mail-attach");
  await press("file-results");
  await press("mail-send");
  await press("task-finished");
  await press("check-next");

  await fireEvent.press(screen.getByLabelText(/^Mrs Funke Adeyemi, Library rules/));
  await press("mail-forward");
  await type("field-to", "ifeoma.okafor@postbox.ng, david.etim@postbox.ng");
  await press("mail-send");
  await press("task-finished");
  await press("check-next");

  for (const s of checkInbox(1).filter((x) => x.truth?.phishing)) {
    await fireEvent.press(screen.getByLabelText(new RegExp(`^${s.from.name}, ${s.subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)));
    await press("mail-report");
    await press(`sign-${s.truth?.signs[0]}`);
    await press("dialog-confirm");
    // The check says what happened, never whether it was right.
    expect(screen.queryByText("Right: it is phishing.")).toBeNull();
    await press("mail-back");
  }
  await press("task-finished");
  await press("check-next");
  expect(screen.getByText("Mastered: Email and phishing")).toBeTruthy();
  expect(screen.getByText("3 of 3")).toBeTruthy();
  expect(mockRecord).toHaveBeenCalledWith("email", { kind: "check", passed: true });
});

it("a check handed in untouched is Not yet, with what was missed", async () => {
  await render(<EmailLab lab={labOf("email")!} seed={1} />);
  await press("tab-check");
  await press("check-start");
  for (let i = 0; i < 3; i++) {
    await press("task-finished");
    await press("check-next");
  }
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByText("0 of 3")).toBeTruthy();
  expect(screen.getByText(/• A message was sent to Mr Musa Danjuma/)).toBeTruthy();
  expect(screen.queryByText(/• To is vp.academics/)).toBeNull();
  expect(mockRecord).toHaveBeenCalledWith("email", { kind: "check", passed: false });
});
