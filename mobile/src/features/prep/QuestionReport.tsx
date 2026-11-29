// "Report a problem" on a question, as the website has it beside every
// question (web/src/prep/QuestionMeta.tsx): a reason and a few words, sent
// to the people who check the question bank. The reasons and when a report
// may go are the website's own (web/src/prep/questionMeta.ts), so both ask
// the same; the sheet is the app's one report sheet.
import { useState } from "react";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { ReportLink, ReportProblem } from "@/components/ReportProblem";
import { reportReady, reportReasons } from "../../../../web/src/prep/questionMeta";

// The API's own list of reasons; the website's names are the same.
type Why = components["schemas"]["QuestionReportIn"]["reason"];
const REASONS = reportReasons.map((r) => [r.value as Why, r.label] as [Why, string]);

export function QuestionReport({ questionId }: { questionId: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ReportLink onPress={() => setOpen(true)} testID={`report-question-${questionId}`} />
      {/* Mounted only while open: a player has one per question shown. */}
      {open ? (
        <ReportProblem<Why> open title="Report a problem" testID="question-report"
          about="Tell us what is wrong with this question."
          who="The people who check our questions will look at it."
          reasons={REASONS} ready={(r, note) => reportReady(r ?? "", note)}
          send={async ({ reason, note }) => {
            await api.post("/api/v1/qbank/questions/{id}/reports", { reason, ...(note ? { details: note } : {}) }, { params: { id: questionId } });
            return { message: "Thank you. The problem is reported." };
          }}
          onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
