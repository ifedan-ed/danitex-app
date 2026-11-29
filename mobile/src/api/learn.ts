// Names for the generated API types the learning and account screens use
// (readings, videos, the library, the tutor, forums, help, the inbox, the
// account), so a screen says `Reading` rather than spelling the schema's
// path each time. All come from schema.d.ts (`npm run gen`); none is
// written by hand.
import type { components } from "./schema";

type S = components["schemas"];

export type ReadingSubject = S["ReadingSubject"];
export type ReadingLevel = S["ReadingLevel"];
export type ReadingSummary = S["ReadingSummary"];
export type Reading = S["ReadingOut"];
export type Topic = S["TopicOut"];
export type Video = S["VideoOut"];
export type VideoHit = S["VideoHit"];
export type LibraryTitle = S["LibraryTitleOut"];
export type ChapterRef = S["ChapterRef"];
export type Chapter = S["ChapterOut"];
export type Listen = S["ListenOut"];
export type TutorStatus = S["TutorStatus"];
export type TutorConversation = S["TutorConversationView"];
export type TutorMessage = S["TutorMessageView"];
export type TutorPart = S["Part"];
export type ForumBoard = S["ForumBoardOut"];
export type ForumThreadSummary = S["ForumThreadSummary"];
export type ForumThread = S["ForumThreadOutBody"];
export type ForumPost = S["ForumPostOut"];
export type HelpEntry = S["HelpEntryOut"];
export type HelpCollection = S["HelpCollectionOut"];
export type HelpArticle = S["HelpArticlePageOutBody"];
export type HelpAnswer = S["HelpAskOutBody"];
export type InboxNotice = S["InboxNotice"];
export type InboxPage = S["InboxOutBody"];
export type Me = S["UserResponse"];
export type SigninOverview = S["Overview"];
export type DeviceSession = S["Session"];
export type DeletionPlan = S["DeletionPlan"];
