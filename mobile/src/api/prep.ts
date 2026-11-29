// Names for the generated API types Prep's screens use (src/api/schema.d.ts,
// `npm run gen`). Written once here so a screen says `Session`, not
// components["schemas"]["PrepSessionView"]; a change to the API still shows
// up as a type error wherever a field went away.
import type { components } from "./schema";

type S = components["schemas"];

export type Subject = S["SubjectOut"];
export type Topic = S["TopicOut"];
export type Target = S["TargetOut"];
export type FacetCount = S["FacetCount"];
export type Facets = Record<string, FacetCount[] | null>;
export type PrepRequest = Omit<S["Request"], "$schema">;
export type Session = S["PrepSessionView"];
export type SessionQuestion = S["PrepSessionQuestion"];
export type Question = S["PublicQuestion"];
export type Reveal = S["Reveal"];
export type Passage = S["PassageView"];
export type PassageRef = S["PassageRef"];
export type Section = S["PrepSectionView"];
export type AnswerOut = S["PrepAnswerOut"];
export type Result = S["PrepResultView"];
export type TopicScore = S["TopicScore"];
export type SessionItem = S["PrepSessionItem"];
export type Progress = S["Progress"];
export type ScorePoint = S["ScorePoint"];
export type WeakTopic = S["WeakTopic"];
export type ImageSize = S["ImageSize"];
export type Blueprint = S["BlueprintView"];
export type CbtSetup = S["CbtSetupBody"];
export type CbtSubject = S["CbtSubjectOption"];
export type CbtRequest = Omit<S["CBTRequest"], "$schema">;
export type TheoryList = S["TheoryListOutBody"];
// A graph question's worked parts (docs/theory.md, "Graph and table
// questions"). Go pointers the document does not mark nullable are null
// where a part is absent.
export type PublicWorked = Omit<S["PublicWorked"], "graph" | "table"> & {
  graph: (Omit<S["PublicWorkedGraph"], "scale"> & { scale: S["PublicScale"] | null }) | null;
  table: S["PublicTable"] | null;
};
export type WorkedCheck = Omit<S["WorkedCheck"], "graph" | "table" | "true_graph"> & {
  graph: S["WorkedGraphCheck"] | null;
  table: S["TableCheck"] | null;
  true_graph: S["TrueGraph"] | null;
};
export type TheoryQuestion = Omit<S["TheoryQuestionOut"], "worked"> & { worked: PublicWorked | null };
export type TheoryMarked = Omit<S["TheoryMarked"], "worked"> & { worked: WorkedCheck | null };
export type SavedPage = S["SavedPage"];
export type SavedQuestion = S["SavedQuestion"];
export type PackView = S["PackView"];
export type PackDownload = S["PackDownload"];
export type PackQuestion = S["PackDownloadQuestion"];
export type PracticalSubject = S["PracticalSubject"];
export type PracticalTopic = S["PracticalTopic"];
export type Practical = S["PublicPractical"];
export type PracticalReveal = S["PracticalReveal"];
export type Told = S["Told"];
export type WalkAsk = Omit<S["WalkThroughBody"], "$schema">;
export type KeyPoint = S["CombinedPoint"];
