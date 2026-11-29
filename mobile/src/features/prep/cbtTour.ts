// "How the CBT works": the short tour before a first JAMB CBT paper
// (web/src/prep/cbt/CbtTour.tsx and the tour's lines in cbt.ts), as words a
// test can hold, apart from the sheet that shows them (CbtTour.tsx).
//
// The website's words, except where they would be wrong on a phone:
// - its "The keys" step is about a computer's keyboard (A to D, N, P, S),
//   which the app's player does not use, so it is left out;
// - the palette is a sheet of every question from the middle button at
//   the foot, not a drawer of one subject's beside the question;
// - the app's clock turns red at five minutes;
// - submitting is Finish, then Finish or Keep going, not S, Y and N.
//
// The clock step says what the chosen clock does when the learner leaves,
// as the website's does (cbt.ts tourClockLine): by default it stops, and
// only "Runs on, as JAMB's" keeps it running. The tour is opened from the
// setup, where that choice is on screen, so it describes that choice and
// not both.
//
// The website shows it before every paper until "Don't show this again" is
// ticked. Here it is shown before the first paper only, with no box to
// tick: anyone who wants it again opens it from the setup's help button.
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { IconName } from "@/components/Icon";
import type { CbtChoice } from "./cbt";

export const TOUR_SEEN_KEY = "dx:cbt-tour-seen";

export interface TourStep {
  icon: IconName;
  title: string;
  /** Paragraphs before the palette's legend (when the step has one). */
  lines: string[];
  legend?: boolean;
  /** Paragraphs after the legend. */
  after?: string[];
  /** The closing aside, set apart. */
  note?: string;
}

/** What leaving does to the clock chosen, in the clock step. */
export function tourClockLine(clock: CbtChoice["clock"]): string {
  return clock === "real"
    ? "Every answer is saved as you give it. You chose Runs on, as JAMB's: leave the app and the clock keeps running; come back to carry on. At zero your paper is submitted for you."
    : "Every answer is saved as you give it. Leave the app or lose the connection and the clock stops until you come back, then you carry on where you left off. At zero your paper is submitted for you.";
}

/** The tour's steps, with the clock step for the clock chosen. */
export const tourSteps = (clock: CbtChoice["clock"]): TourStep[] => [
  {
    icon: "grid", title: "The screen",
    lines: ["Your subjects are tabs across the top: Use of English first, then the three you chose. Every question is numbered in the palette, which opens from the middle button at the foot of the screen."],
    legend: true,
    after: ["Jump to any question from the palette. You can change an answer as often as you like until you submit."],
  },
  {
    icon: "timer", title: "One clock",
    lines: [
      "One timer runs for the whole paper, at the top of the screen. It turns red at five minutes.",
      tourClockLine(clock),
    ],
  },
  {
    icon: "calc", title: "Calculator and submitting",
    lines: [
      "The Calculator button under the question opens a basic calculator.",
      "When you are done, press Finish, check what is not answered, then Finish to submit or Keep going to go back.",
    ],
    note: "This is practice. Your score is worked out as JAMB scales a paper, out of 400, but it is not JAMB's score and predicts nothing.",
  },
];

/** Whether this phone has been shown the tour. A phone that cannot read
 * its storage says no: the tour is shown again, and can be skipped. */
export async function tourSeen(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(TOUR_SEEN_KEY)) === "1";
  } catch {
    return false;
  }
}

/** Keep that the tour has been shown. It names the phone, not the person,
 * so it stays through a sign-out (lib/wipe.ts, KEPT). */
export async function rememberTour(): Promise<void> {
  try {
    await AsyncStorage.setItem(TOUR_SEEN_KEY, "1");
  } catch {
    // Not kept: the tour is shown before the next paper too.
  }
}
