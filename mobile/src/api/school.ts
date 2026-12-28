// Names for the generated API types the School app's screens use, read from
// the schema (schema.d.ts) so they change with the API, never by hand.
import type { components } from "./schema";

type S = components["schemas"];

export type SessionOut = S["SessionOut"];
export type TermOut = S["TermOut"];
export type MyClasses = S["MyClassesOutBody"];
export type MyClassSubject = S["MyClassSubject"];
export type ArmOut = S["ArmOut"];
export type Sheet = S["SheetOutBody"];
export type SheetRow = S["SheetRow"];
export type ScoreComponent = S["ScoreComponent"];
export type RosterEntry = S["RosterEntry"];
export type AttendanceMark = S["AttendanceMark"];
export type ArmRemarks = S["ArmRemarksOutBody"];
export type StudentRemarks = S["StudentRemarks"];
export type ArmRatings = S["ArmRatingsOutBody"];
export type StudentRatings = S["StudentRatings"];
export type RatingDomain = S["RatingDomain"];
export type RatingLevel = S["RatingLevel"];
export type FeeMine = S["FeeMine"];
export type PayerView = S["PayerViewBody"];
export type FeePayment = S["FeePaymentView"];
export type FeeProof = S["FeeProofView"];
export type MyStudent = S["MyStudent"];
export type ReportCard = S["ReportCardOutBody"];
export type CardBody = S["Card"];
export type MyExam = S["MyExamOut"];
export type Exeat = S["ExeatView"];
export type SchoolBookLoan = S["SchoolBookLoanView"];
export type SchoolBookDetail = S["SchoolBookDetail"];
export type SchoolBookBorrower = S["SchoolBookBorrower"];
export type Notices = S["NoticesOutBody"];
export type Announcement = S["AnnouncementView"];
export type SchoolEvent = S["SchoolEventView"];
export type SchoolEventDetail = S["SchoolEventOutBody"];
export type Threads = S["ThreadsOutBody"];
export type Thread = S["ThreadOutBody"];
export type StudentMessage = S["StudentMessageView"];
export type GateDay = S["GateDayOutBody"];
export type GateRosterEntry = S["GateRosterEntry"];
export type RollCall = S["RollCallView"];
export type RollCallEntry = S["RollCallEntryView"];
export type Assignment = S["AssignmentView"];
export type StudentAssignments = S["StudentAssignments"];
export type ArmAssignments = S["Get-api-v1-school-arms-by-id-assignmentsResponse"];

// The office's one day across the school (GET /schools/attendance).
export type SchoolDay = S["SchoolDayOut"];
export type SchoolDayArm = NonNullable<SchoolDay["arms"]>[number];
export type SchoolDayAway = NonNullable<SchoolDay["away"]>[number];
