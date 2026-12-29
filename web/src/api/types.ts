// Names for the generated API types the pages use. Go pointers to structs
// (a reveal, the weakest topic) can be null on the wire, but the OpenAPI
// document does not say so; the corrections are made here, once, rather than
// by guessing in each page.

import type { components } from './schema';

type S = components['schemas'];

export type User = S['UserResponse'];
export type SchoolInfo = S['SchoolInfoOutBody'];
// Where videos are kept (VIDEO_STORE). 'unknown' is the page's own value
// while the server's answer is missing: then neither store's extras show,
// rather than guessing one.
export type VideoStore = S['SiteBody']['video_store'] | 'unknown';
export type Site = Omit<S['SiteBody'], 'video_store'> & { video_store: VideoStore };
export type Branding = S['PublicBranding'];
export type MyRoles = S['MyRolesOutBody'];
export type SchoolRole = NonNullable<MyRoles['roles']>[number];
// A view of a school: office, staff, parent or student (layout/roles.ts).
export type SchoolView = NonNullable<MyRoles['views']>[number];
export type TokenBody = S['TokenBody'];
export type DemoInfo = Omit<S['DemoOutBody'], '$schema' | 'personas'> & { personas: DemoPersona[] | null };
export type DemoPersona = S['DemoPersonaOut'];

export type Subject = S['SubjectOut'];
// The practical suite: which subjects and topics danitex's own practicals
// cover (docs/prep.md#the-practical-suite).
export type PracticalSubject = S['PracticalSubject'];
// The Body Atlas: a learner's quiz results and flashcards (docs/labs-and-atlas.md).
export type AtlasProgress = S['AtlasProgress'];
export type AtlasAttemptIn = S['AtlasAttemptIn'];
export type AtlasAttemptOut = S['AtlasAttemptOut'];
export type AtlasCard = S['AtlasCardOut'];
export type AtlasCards = S['AtlasCards'];
export type AtlasGrade = S['AtlasReviewIn']['grade'];
export type PracticalTopic = S['PracticalTopic'];
// A practical with a virtual lab (GET /prep/labs), opened alone with practical_id.
export type LabPractical = S['LabPractical'];
export type Topic = S['TopicOut'];
// The subjects this person writes questions in, per bank (GET /qbank/writable-subjects).
export type WritableSubjects = S['WritableSubjectsOutBody'];
export type Target = S['TargetOut'];
export type FacetCount = S['FacetCount'];
export type Facets = Record<string, FacetCount[] | null>;
export type DealableFacets = Omit<S['DealableFacetsOutBody'], '$schema'>;

export type PrepRequest = Omit<S['Request'], '$schema'>;
export type Reveal = Omit<S['Reveal'], 'practical' | 'explanation_image_size'> & {
  practical: PracticalReveal | null;
  explanation_image_size: S['ImageSize'] | null;
};
export type PublicQuestion = Omit<S['PublicQuestion'], 'practical' | 'stem_image_size'> & {
  practical: PublicPractical | null;
  stem_image_size: S['ImageSize'] | null;
};

// Practicals: the task as a learner sees it, what danitex checked, and the
// whole practical as an editor writes it. Tables and graphs are optional
// parts, so they may be null.
export type PublicPractical = Omit<S['PublicPractical'], 'table' | 'graph'> & {
  table: S['PublicTable'] | null;
  graph: S['PublicGraph'] | null;
};
export type PublicGraph = S['PublicGraph'];
// SQL and sheet steps (docs/prep.md, "SQL and spreadsheet steps").
export type PublicStep = S['PublicStep'];
export type PublicSheet = S['PublicSheet'];
export type Dataset = S['Dataset'];
export type PublicTable = S['PublicTable'];
export type Point = S['Point'];
export type PracticalCheck = Omit<S['PracticalCheck'], 'table' | 'graph'> & {
  table: S['TableCheck'] | null;
  graph: S['GraphCheck'] | null;
};
export type PracticalReveal = Omit<S['PracticalReveal'], 'check'> & { check: PracticalCheck };
// A real run of a practical, frame by frame (docs/prep.md#watching-a-real-run).
export type PracticalRun = S['Run'];
export type RunFrame = S['RunFrame'];
export type RunReading = S['Reading'];
// Admissions: a school's intake (docs/schools-and-results.md).
export type AdmissionRound = S['RoundView'];
export type AdmissionRoundIn = Omit<S['RoundBody'], '$schema'>;
export type Applicant = S['ApplicantView'];
export type ApplicationIn = Omit<S['ApplyBody'], '$schema'>;
export type AdmissionForm = S['Form'];
export type AdmissionFormQuestion = S['FormQuestion'];
export type AdmissionFormDocument = S['FormDocument'];
// Admitting: what it would do, and what it did.
export type AdmissionPlan = S['AdmissionPlanOutBody'];
export type DrawingCheck = S['DrawingCheckOutBody'];
export type ContextCheck = S['ContextCheckOutBody'];
export type Admitted = S['AdmittedOutBody'];
// An applicant's own documents, read with their reference and PIN.
export type MyDocuments = S['MyDocumentsOutBody'];
export type WantedDocument = S['WantedDocument'];
export type AdmissionCriteria = S['Criteria'];
export type AdmissionBatch = S['Batch'];
export type AdmissionBatchGiven = S['BatchView'];
export type AdmissionOutcome = S['OutcomeOutBody'];
export type IntakePlaces = S['Places'];
export type AdmissionPaper = S['PaperView'];
export type ToInvite = S['ToInvite'];
export type ApplicantDocument = S['DocumentView'];
export type AdmissionWeight = S['Weight'];
export type House = S['HouseView'];
export type HouseStudent = S['HouseStudent'];
export type Exeat = S['ExeatView'];
export type ExeatIn = S['ExeatIn'];
export type StudentProfile = S['StudentProfile'];
export type RollCall = S['RollCallView'];
export type RollCallEntry = S['RollCallEntryView'];
export type Whereabouts = S['Mark']['whereabouts'];
export type SittingQuestion = S['SittingQuestion'];

export type Practical = S['Practical'];
// Being walked through a practical, one value at a time (prep.md).
export type WalkAsk = Omit<S['WalkThroughBody'], '$schema'>;
export type Told = Omit<S['Told'], '$schema'>;
export type Criterion = S['Criterion'];
// Groups (passages, shared figures and tables, cases): a question's place in
// one is null when it stands alone.
export type PassageRef = S['PassageRef'];
// image_size is null without a picture (Huma does not mark the pointer).
export type Passage = Omit<S['PassageView'], 'image_size'> & { image_size?: ImageSize | null };
export type SessionQuestion = Omit<S['PrepSessionQuestion'], 'reveal' | 'question' | 'group'> & {
  reveal: Reveal | null; question: PublicQuestion; group?: PassageRef | null;
};
export type PrepSession = Omit<S['PrepSessionView'], 'questions' | 'groups' | 'sat'> & {
  questions: SessionQuestion[] | null; groups?: Passage[] | null;
  // An SAT module's place in its mock; null (or absent) for any other session.
  sat?: S['SatSessionRef'] | null;
};
export type AnswerIn = S['PrepAnswerIn'];
export type AnswerOut = Omit<S['PrepAnswerOut'], 'reveal'> & { reveal: Reveal | null };
export type TopicScore = S['TopicScore'];
export type PrepResult = Omit<S['PrepResultView'], 'weakest' | 'cbt'> & { weakest: TopicScore | null; cbt: CbtResult | null };

// CBT practice (docs/prep.md#cbt-practice).
export type CbtSubjectOption = S['CbtSubjectOption'];
// A set text (a novel, a play) a mock or a CBT paper may add, with its questions.
export type SetText = S['SetTextOut'];
export type CbtSetup = Omit<S['CbtSetupBody'], 'english'> & { english: CbtSubjectOption | null };
export type CbtRequest = Omit<S['CBTRequest'], '$schema'>;
export type CbtResult = S['CbtResult'];
export type CbtSectionResult = S['CbtSectionResult'];
export type CbtAttempt = S['CbtAttempt'];
export type PrepSection = S['PrepSectionView'];

// SAT-style practice (docs/prep.md#sat-practice).
export type SatSetup = S['SatSetupBody'];
export type SatDomain = S['SatDomainView'];
export type SatRequest = Omit<S['SATRequest'], '$schema'>;
export type SatModule = S['SatModuleView'];
export type SatMock = Omit<S['SatMockView'], 'current'> & { current: SatModule | null };
export type SatResult = Omit<S['SatResult'], 'total'> & { total: SatBand | null };
export type SatSectionResult = S['SatSectionResult'];
export type SatBand = S['Band'];
export type SavedQuestion = Omit<S['SavedQuestion'], 'reveal' | 'question'> & { reveal: Reveal | null; question: PublicQuestion };
export type SavedPage = Omit<S['SavedPage'], 'items'> & { items: SavedQuestion[] | null };

export type PrepSessionItem = S['PrepSessionItem'];
// Pause and exit (docs/prep.md#pause-and-exit).
export type PrepClock = S['PrepClockView'];
export type ImageSize = S['ImageSize'];
// "Report a problem" (docs/question-bank.md#reports).
export type QuestionReport = S['QuestionReportView'];
export type ReportQueue = Omit<S['ReportQueue'], 'items'> & { items: QuestionReport[] | null };
export type ReportReason = QuestionReport['reason'];
export type ScorePoint = S['ScorePoint'];
export type WeakTopic = S['WeakTopic'];
export type Progress = S['Progress'];
export type Pack = S['PackView'];
export type PackPage = S['PackPageBody'];
// What a curator writes (POST and PUT /prep/packs): everything but its
// status and version.
export type PackFields = S['Pack'];
export type Blueprint = S['BlueprintView'];
// What a moderator sends to create or replace a blueprint (Platform › Mock papers).
export type BlueprintIn = Omit<S['Blueprint'], '$schema'>;
export type BlueprintPoolTopic = S['BlueprintPoolTopic'];

export type MyStudent = S['MyStudent'];
export type ReportCardOut = S['ReportCardOutBody'];
export type Card = S['Card'];
export type SubjectResult = S['SubjectResult'];
export type ReportLayout = S['ReportLayout'];

// School staff: the calendar, classes, mark sheets, registers, results.
export type Session = S['SessionOut'];
// One device the person is signed in on (GET /auth/sessions).
export type Device = S['Session'];
export type Term = S['TermOut'];
export type Arm = S['ArmOut'];
export type ClassSubject = S['ClassSubjectOut'];
export type MyClassSubject = S['MyClassSubject'];
export type MyClasses = S['MyClassesOutBody'];
export type RosterEntry = S['RosterEntry'];
export type Sheet = S['SheetOutBody'];
export type SheetRow = S['SheetRow'];
export type ScoreComponent = S['ScoreComponent'];
export type GradeBand = S['GradeBand'];
export type Broadsheet = S['BroadsheetOutBody'];
export type BroadsheetStudent = S['BroadsheetStudent'];
export type ScoreProblem = S['ScoreProblem'];
export type MissingMark = S['MissingMark'];
export type AttendanceMark = S['AttendanceMark'];
export type ArmRatings = S['ArmRatingsOutBody'];
export type StudentRatings = S['StudentRatings'];
export type RatingDomain = S['RatingDomain'];
export type RatingLevel = S['RatingLevel'];
export type ArmRemarks = S['ArmRemarksOutBody'];
export type StudentRemarks = S['StudentRemarks'];
export type ReadyComments = S['ReadyCommentsOutBody'];
export type Settings = S['Settings'];
export type SettingsBilling = S['BillingView'];
export type SchoolBranding = S['Branding'];
export type SettingsOut = S['SettingsOutBody'];
export type Student = S['StudentOut'];
export type NewStudent = Omit<S['Student'], '$schema'>;
export type ResultsAction = 'submit' | 'return' | 'approve' | 'release';
export type ReturnNote = S['ReturnNote'];

// Setting a school up (docs/schools-and-results.md, "Setting up a school").
export type StaffMember = S['StaffOut'];
export type StaffList = S['StaffListBody'];
export type StaffRole = 'admin' | 'teacher' | 'house_master' | 'gateman' | 'driver' | 'bursar' | 'librarian';
export type InviteOutcome = S['InviteOutcome'];
export type InviteResult = S['InviteOutBody'];
// Somebody with an account already, asked to join the staff and not yet
// accepted: as the school typed them.
export type StaffRequest = S['StaffRequest'];
// The same, as the person asked sees it on Your account.
export type MyStaffRequest = S['MyStaffRequest'];
export type LevelSubjects = S['LevelSubjectsOut'];
export type Level = S['LevelOut'];
export type Enrolment = S['EnrolmentOut'];
export type SetupCounts = S['SetupOut'];
export type SetupChat = S['AssistantOutBody'];
export type SetupChatItem = S['AssistantItem'];
export type SetupProposal = S['AssistantProposal'];
export type ChatFile = S['AssistantFile'];
export type ChatFileLimits = S['AssistantFileLimits'];
export type ImportResult = S['ImportOutBody'];
export type Assignment = S['Assignment'];
export type Annual = S['AnnualOutBody'];
export type AnnualStudent = S['AnnualStudent'];
export type AnnualSubject = S['AnnualSubject'];
export type AnnualTermOut = S['AnnualTermOut'];
export type AnnualCard = S['AnnualCard'];

// danitex Exams. A results row's `result` is a Go pointer: null while the
// attempt runs.
export type ExamSettings = Omit<S['ExamSettings'], '$schema'>;
export type PaperItem = S['PaperItem'];
// A question pool (docs/exams.md, "Question pools"): a Go pointer, null for
// a fixed paper.
export type PoolRules = S['PoolRules'];
export type PoolPart = S['PoolPart'];
export type ExamPool = S['ExamPoolOut'];
// Sections (docs/exams.md, "Sections"): a section's pool is a Go pointer too.
export type ExamSection = Omit<S['ExamSectionOut'], 'pool'> & { pool: ExamPool | null };
export type SectionSettings = S['SectionSettings'];
export type SectionResult = S['SectionResult'];
export type PaperSection = S['PaperSectionOut'];
export type SectionStat = S['SectionStat'];
export type Exam = Omit<S['ExamOut'], 'pool' | 'sections'> & { pool: ExamPool | null; sections: ExamSection[] | null };
// "Share with my students": a school's own questions in Prep for its own
// students once nothing can leak (docs/question-bank.md, "Sharing with students").
export type QuestionSharing = S['QuestionSharing'];
export type QuestionHold = S['QuestionHold'];
export type ExamSharing = S['ExamSharing'];
export type PrepSchool = S['PrepSchoolOut'];
export type ExamQuestion = S['ExamQuestionOut'];
export type BankQuestion = S['Question'];
export type ExamListItem = S['ExamListItem'];
export type ExamCandidate = S['ExamCandidateOut'];
export type PinSlip = S['ExamPINSlip'];
export type PinSlips = S['ExamPINsOutBody'];
// What "Email PINs" did: how many went, and how many were skipped why.
export type PinEmailResult = S['ExamPINEmailOutBody'];
// A monitor row's camera is a Go pointer: null in the hall and before starting.
export type ExamCamera = S['ExamCamera'];
// A pause is a pointer in Go: null when there is none, which the generated
// schema does not say.
export type AttemptPause = S['AttemptPause'];
export type MonitorRow = Omit<S['ExamMonitorRow'], 'camera'> & { camera: ExamCamera | null };
export type Monitor = Omit<S['ExamMonitorOutBody'], 'rows'> & { rows: MonitorRow[] | null };
export type AttemptFlags = S['AttemptFlags'];
export type AttemptResult = S['AttemptResult'];
export type ExamResultRow = Omit<S['ExamResultRow'], 'result'> & { result: AttemptResult | null };
export type AttemptQuestion = Omit<S['ExamAttemptQuestion'], 'group'> & { group?: PassageRef | null };
export type ExamAttempt = Omit<S['ExamAttemptOutBody'], 'questions' | 'groups'> & { questions: AttemptQuestion[] | null; groups?: Passage[] | null };
export type ExamMarkIn = S['ExamMarkIn'];
export type TimelineEvent = S['ExamTimelineEvent'];
export type MyExam = S['MyExamOut'];
export type SebSettings = S['SebSettingsOut'];
export type PaperQuestion = Omit<S['ExamPaperQuestion'], 'question' | 'group'> & {
  question: Omit<S['PublicQuestion'], 'stem_image_size'> & { stem_image_size: S['ImageSize'] | null };
  group?: PassageRef | null;
};
export type ExamPaper = Omit<S['ExamPaper'], 'questions' | 'groups' | 'sections'> & {
  questions: PaperQuestion[] | null; groups?: Passage[] | null; sections?: PaperSection[] | null;
};
export type ExamAnswerIn = S['ExamAnswerIn'];
export type ExamEventIn = S['ExamEventIn'];
export type ExamResult = S['ExamResultOut'];
// Grades, releasing results and question statistics (exams_release.go, exams_stats.go).
export type ExamGrade = S['ExamGrade'];
// reliability is a Go pointer: null when too few candidates (reliability_hidden says why).
export type ExamStats = Omit<S['ExamStatsOutBody'], 'reliability'> & { reliability: S['PaperReliability'] | null };
export type ExamStatQuestion = S['ExamStatQuestion'];
export type ExamFlag = S['QuestionFlag'];
export type MyExamResults = S['MyExamResults'];
// Remote proctoring.
export type PaperProctoring = S['PaperProctoring'];
export type Snapshot = S['SnapshotOut'];
export type SnapshotReview = S['SnapshotsOutBody'];
export type SnapshotReason = 'interval' | 'no_face' | 'multiple_faces' | 'face_away' | 'motion' | 'focus_lost' | 'fullscreen_exit' | 'paste';
export type SchoolSubject = S['SchoolSubjectOut'];

// The question bank editor, the practical editor among it. A question's
// practical part is null for every type but a practical (a Go pointer the
// document does not mark nullable).
export type QuestionEditorPart = Omit<S['QuestionEditorPart'], 'practical' | 'explanation_image_size' | 'worked'> & {
  practical: Practical | null;
  worked: Worked | null;
  explanation_image_size: S['ImageSize'] | null;
};
export type QuestionGroupPart = S['QuestionGroupPart'];
export type QuestionSetRef = S['QsetRef'];
export type QuestionOut = Omit<S['QuestionOut'], 'editor' | 'practical' | 'stem_image_size' | 'group' | 'sets'> & {
  editor?: QuestionEditorPart;
  practical: PublicPractical | null;
  stem_image_size: S['ImageSize'] | null;
  group?: QuestionGroupPart | null;
  sets?: QuestionSetRef[] | null;
};
// Groups and sets as their editors manage them.
export type QuestionGroup = S['QgroupOut'];
export type QuestionGroupFields = Omit<S['QuestionGroupFields'], '$schema'>;
export type NewQuestionGroup = Omit<S['NewQuestionGroupBody'], '$schema'>;
export type QuestionGroupItem = S['QgroupListItem'];
export type QuestionGroupMember = S['QgroupMemberOut'];
export type QuestionSet = S['QsetOut'];
export type QuestionSetBody = Omit<S['QuestionSetBody'], '$schema'>;
export type NewQuestion = Omit<S['NewQuestionBody'], '$schema'>;
export type QuestionFields = Omit<S['QuestionFields'], '$schema'>;
export type QuestionPage = Omit<S['QuestionPageBody'], 'questions'> & { questions: QuestionOut[] | null };
export type QbankImage = S['QbankImageOutBody'];
export type QbankImageUpload = S['QbankUploadOutBody'];
export type ReadingSummary = S['ReadingSummary'];
export type Reading = Omit<S['ReadingOut'], 'worked_problems'> & { worked_problems: WorkedProblem[] | null };
// A lesson's worked problem: the question as asked and its working.
export type WorkedProblem = Omit<S['WorkedProblemOut'], 'question' | 'working'> & { question: PublicQuestion; working: Reveal };
export type ReadingFields = Omit<S['NewReadingBody'], '$schema'>;
export type ReadingRights = S['ReadingRights'];
export type ReadingPage = S['ReadingPageBody'];
export type ReadingSubjects = S['ReadingSubjectsOutBody'];
export type ReadingImageUpload = S['ReadingImageUploadOutBody'];
export type ReadingVersion = S['VersionOut'];
// A question's history: the same shape, kept apart because it is read by
// the bank's editor rather than the lesson's.
export type QuestionVersion = S['VersionOut'];

// The danitex Library: a title on the shelf, with the formats it can be
// read in (docs/library.md).
export type LibraryTitle = Omit<S['LibraryTitleOut'], 'formats' | 'subjects'> & {
  formats: S['LibraryFormat'][] | null;
  subjects: string[] | null;
};
export type LibraryFormat = S['LibraryFormat'];
// Its cover art's size and version; the picture is fetched on its own.
export type LibraryCover = S['LibraryCover'];
// Reading a book: its chapters, and a reader's own marks on them.
export type ChapterRef = S['ChapterRef'];
export type Chapter = S['ChapterOut'];
export type Highlight = S['HighlightOut'];
// Listening to a chapter: its recording's signed address and sentence times.
export type Listen = Omit<S['ListenOut'], 'sentences'> & { sentences: S['ListenSentence'][] | null };
// No published reading covers the topic: the API sends null.
export type ReadingForTopic = { reading: ReadingSummary | null };
// The platform admin's pages (platform/).
export type PlatformSchool = S['SchoolOut'];
export type Access = PlatformSchool['access'];
export type BillingStatus = PlatformSchool['billing_status'];
// A school's own domain: what its A record (or, through Cloudflare, its
// CNAME) points at, a DNS check, and its state at Cloudflare.
export type DomainSetup = S['DomainSetupOutBody'];
export type DomainCheck = S['DomainCheckOutBody'];
export type DomainStatus = S['DomainStatusOutBody'];
export type DomainRecord = S['DomainRecordOut'];
export type AuditEntry = S['AuditEntry'];
export type AuditPage = S['AuditPageBody'];
export type AuditVerify = S['VerifyOutBody'];
export type PlatformStats = S['PlatformStatsOutBody'];
export type PlatformPerson = S['PlatformPersonOutBody'];
// danitex teachers: the platform's content editors and their subjects.
export type ContentEditor = Omit<S['ContentEditor'], 'subjects'> & { subjects: S['ContentEditorSubject'][] | null };
export type MyTeacherOffer = S['MyTeacherOfferOutBody'];
export type EditorInvited = Omit<S['EditorInviteOutBody'], 'editor'> & { editor: ContentEditor };
export type TutorStatus = S['TutorStatus'];
export type TutorConversation = S['TutorConversationView'];
export type TutorPart = S['Part'];
export type TutorMessage = Omit<S['TutorMessageView'], 'parts'> & { parts: TutorPart[] | null };
export type TutorThread = { conversation: TutorConversation; messages: TutorMessage[] | null };
export type TutorConversationIn = Omit<S['TutorConversationIn'], '$schema'>;
// A picture or sound clip a learner attached to a question. note is what the
// tutor cannot do with it yet, in the learner's own words, from the server.
export type TutorAttachment = S['TutorAttachmentOut'];

// danitex Forums (src/forum). A thread's board or group, a notification's
// actor and a ban are Go pointers: null on the wire when absent.
export type ForumMe = Omit<S['ForumMe'], 'ban'> & { ban: S['ForumBan'] | null };
export type ForumPerson = S['ForumPerson'];
export type ForumBoard = S['ForumBoardOut'];
export type ForumBoardPage = S['Get-api-v1-forums-boards-by-slugResponse'];
export type ForumThreadSummary = S['ForumThreadSummary'];
export type ForumThreadPage = Omit<S['ForumThreadPage'], 'threads'> & { threads: ForumThreadSummary[] | null };
export type ForumPost = Omit<S['ForumPostOut'], 'quote'> & { quote: S['ForumQuote'] | null };
export type ForumQuestionCard = S['ForumQuestionCard'];
export type ForumReadingCard = S['ForumReadingCard'];
export type ForumThread = Omit<S['ForumThreadOutBody'], 'board' | 'group' | 'posts'> & {
  board: ForumBoard | null;
  group: S['ForumGroupRef'] | null;
  posts: ForumPost[] | null;
};
export type ForumThreadRights = S['ForumThreadRights'];
export type ForumCreated = S['ForumCreatedOutBody'];
export type ForumSearch = S['Get-api-v1-forums-searchResponse'];
export type ForumGroupSummary = S['ForumGroupSummary'];
export type ForumGroupPage = S['Get-api-v1-forums-groupsResponse'];
export type ForumGroup = Omit<S['ForumGroupDetail'], 'owner'> & { owner: ForumPerson | null };
export type ForumGroupIn = Omit<S['ForumGroupIn'], '$schema'>;
export type ForumGroupMember = S['ForumGroupMember'];
export type ForumJoin = S['ForumJoinOutBody'];
export type ForumProfile = S['ForumProfileOutBody'];
export type ForumNotification = S['ForumNotification'];
export type ForumReport = S['ForumReportOut'];
// A report on a person's forum name or a study group's words.
export type ForumNameReport = S['ForumNameReportOut'];
export type ForumGIF = S['ForumGIFOut'];
export type ForumGIFs = Omit<S['Get-api-v1-forums-gifsResponse'], 'gifs'> & { gifs: ForumGIF[] | null };
export type ForumBan = S['ForumBanOut'];
export type ForumWord = S['ForumWordOut'];
export type ForumBlock = S['ForumBlockOut'];
export type ForumVersion = S['ForumVersion'];
export type ForumImage = S['Upload-forum-imageResponse'];
export type ForumVote = S['Post-forum-voteResponse'];
export type ForumSort = 'active' | 'new' | 'top' | 'unanswered';
export type Video = S['VideoOut'];
export type VideoPage = Omit<S['VideoPage'], '$schema'> & { videos: Video[] | null };
export type VideoDownload = Omit<S['VideoDownload'], '$schema'>;
// A video as a learner's search finds it: with its topic and subject.
export type VideoHit = S['VideoHit'];
export type VideoPosition = Omit<S['VideoPosition'], '$schema'>;
export type VideoPositionIn = Omit<S['VideoPositionIn'], '$schema'>;
export type QuestionVideos = S['QuestionVideos'];
export type WantedTopic = S['WantedTopic'];
export type ExplainingVideos = S['ExplainingVideos'];
export type VideoFields = Omit<S['VideoFields'], '$schema'>;
export type VideoUploadIn = Omit<S['VideoUploadIn'], '$schema'>;
export type VideoUploadOut = S['VideoUploadOut'];
export type VideoUploadStatus = S['VideoUploadStatus'];
export type ForumAIOut = S['ForumAIOut'];
export type ForumDiscussed = S['ForumDiscussed'];
export type ForumQuestionThreads = Omit<S['ForumQuestionThreads'], 'question' | 'threads'> & {
  question: ForumQuestionCard | null;
  threads: ForumThreadSummary[] | null;
};

// Announcements and messages (docs/schools-and-results.md, "Announcements
// and messages"): what the office posts, and a thread per student between
// home and the form teacher.
export type Notices = S['NoticesOutBody'];
export type Announcement = S['AnnouncementView'];
export type AnnouncementIn = Omit<S['AnnouncementIn'], '$schema'>;
export type MessageThreads = S['ThreadsOutBody'];
export type MessageThread = S['ThreadView'];
export type MessageStudent = S['MessageStudent'];
export type StudentThread = S['ThreadOutBody'];
export type StudentMessage = S['StudentMessageView'];

// The weekly timetable (docs/timetable.md).
export type TimetableOther = S['TimetableOther'];
export type TimetablePeriod = Omit<S['TimetablePeriod'], 'other'> & { other: TimetableOther[] };
export type TimetableWeek = { days: number[]; periods: TimetablePeriod[] };
export type TimetableLesson = S['TimetableLesson'];
export type TimetableChoice = S['TimetableChoice'];
export type Timetable = Omit<S['TimetableOutBody'], '$schema' | 'week' | 'choices' | 'lessons'> &
  { week: TimetableWeek; choices: TimetableChoice[]; lessons: TimetableLesson[] };
export type TimetableSubject = S['TimetableSubject'];
export type ArmTimetable = Omit<S['ArmTimetableOutBody'], '$schema' | 'week' | 'lessons' | 'subjects' | 'copy_from'> &
  { week: TimetableWeek; lessons: TimetableLesson[]; subjects: TimetableSubject[]; copy_from: S['TimetableCopyFrom'] | null };
export type TimetableTaken = S['TimetableTaken'];
export type TimetableClash = Omit<S['TimetableClash'], 'lessons'> & { lessons: TimetableTaken[] };
export type TimetableBusy = S['TimetableBusy'];
export type LessonIn = S['LessonIn'];
// Live lessons (docs/live-lessons.md).
export type LiveLessonsNow = S['LessonsNowOutBody'];
export type LiveClass = S['LiveClass'];
export type LiveLesson = S['LiveLessonView'];
export type LiveLessonRecord = S['LiveLessonRecord'];

// The school's own library (docs/school-library.md): its books and copies,
// who has them, and the school's rules for lending.
export type SchoolBook = S['SchoolBookView'];
export type SchoolBookDetail = S['SchoolBookDetail'];
export type SchoolBookCopy = S['SchoolBookCopyView'];
export type SchoolBookFields = S['SchoolBookFields'];
export type SchoolBookLoan = S['SchoolBookLoanView'];
export type SchoolBookBorrower = S['SchoolBookBorrower'];
export type SchoolBookScanned = S['SchoolBookScanned'];
export type SchoolBookSettings = Omit<S['SchoolBookSettingsView'], '$schema'>;

// Assignments (docs/schools-and-results.md, "Assignments"): work a
// teacher posts to a class, found by its students and their parents.
export type ClassAssignment = S['AssignmentView'];
export type ClassAssignmentIn = Omit<S['AssignmentIn'], '$schema'>;
export type ClassAssignmentChange = Omit<S['AssignmentChange'], '$schema'>;
export type StudentAssignments = S['StudentAssignments'];
// Deleting your own account (docs/core.md, "Deleting your account").
export type DeletionPlan = S['DeletionPlan'];

// Handing in and marking (docs/schools-and-results.md, "Handing in and marking").
export type MySubmission = S['MySubmission'];
// Drawings in written answers (drawing/, docs/exams.md "Drawings in answers").
export type DrawingOut = S['DrawingOut'];
export type DrawingIn = S['DrawingIn'];
export type DrawingSaved = S['DrawingSavedBody'];
export type DrawingSuggestion = S['DrawingSuggestionOut'];
export type MarkedSubmission = S['MarkedSubmission'];
export type SubmissionFile = S['SubmissionFile'];
export type AssignmentSubmissions = S['SubmissionsOutBody'];
export type SubmissionStatus = MySubmission['status'];
export type ArmAssignments = { class: string; can_post: boolean; can_change_all: boolean; assignments: ClassAssignment[] | null; components: string[] | null };

// Marks from exams and assignments (docs/schools-and-results.md): a piece of
// work's link to a score component, and what it suggests on a mark sheet.
export type CountsTowards = S['CountsTowards'];
export type CountsTowardsIn = Omit<S['CountsTowardsIn'], '$schema'>;
export type ExamLink = S['ExamLinkOutBody'];
export type SheetSource = S['SheetSource'];
export type WorkSuggestion = S['WorkSuggestion'];
export type WorkState = WorkSuggestion['state'];
// What a report card carries besides the term (report_card.annual).
export type AnnualMode = ReportLayout['annual'];

// Promotion criteria per level (docs/schools-and-results.md, "Promotion
// criteria"), and the promotion screen's check of an arm against them.
export type PromotionCriteria = Omit<S['PromotionCriteria'], '$schema'>;
export type SubjectRule = S['SubjectRule'];
export type LevelCriteria = S['LevelCriteriaOut'];
export type PromotionCheck = S['PromotionCheckOutBody'];
export type PromotionVerdict = S['PromotionVerdict'];

// Results over a whole level (docs/schools-and-results.md, "Results over a
// whole level"): every arm of a level merged, for a term or the year.
export type LevelResults = S['LevelResultsOutBody'];
export type LevelStudent = S['LevelStudentOut'];
export type LevelCell = S['LevelCell'];

// Scholarships: danitex's own exams on its own address (docs/scholarships.md).
export type Scholarship = S['ScholarshipView'];
export type ScholarshipDetail = S['ScholarshipDetail'];
// A scholarship's paper with its pool (null: one paper for everyone).
export type ScholarshipPaper = S['ScholarshipPaperView'];
export type ScholarshipCandidate = S['CandidateView'];
export type ScholarshipCandidatePage = S['CandidatePage'];
export type PublicScholarship = S['PublicScholarship'];
export type ScholarshipSitting = S['SittingOut'];
export type ScholarshipResult = Omit<S['Post-api-v1-scholarships-sit-resultResponse'], '$schema'>;

// Scholarship programmes run by organisations (docs/scholarship-programmes.md).
export type Organisation = S['OrganisationView'];
export type OrganisationRow = S['OrganisationRow'];
export type OrgMember = S['MemberView'];
export type ProgrammeForm = Omit<S['Form'], '$schema'>;
export type FormQuestion = S['FormQuestion'];
export type ProgrammeSettings = S['ProgrammeSettings'];
export type ProgrammeRules = S['Rules'];
export type Centre = S['CentreView'];
export type CentreIn = Omit<S['CentreIn'], '$schema'>;
export type ScoreGrid = S['ScoreGrid'];
export type ScoreEntry = S['ScoreEntry'];
export type ScoreImportResult = S['ScoreImportResult'];
export type ScoreImport = S['ScoreImportView'];
export type Award = S['AwardView'];
export type AwardIn = Omit<S['AwardIn'], '$schema'>;
export type Winner = S['WinnerView'];
export type FlyerTexts = S['FlyerTexts'];
export type FlyerText = FlyerTexts['apply'];
export type PublicProgramme = S['PublicProgramme'];
// One of a programme page's standard sections, its heading renamable.
export type ProgrammeSection = S['Section'];
export type PublicAnnouncement = S['PublicAnnouncement'];
export type FeedAnnouncement = S['FeedAnnouncement'];
export type ProgrammeAnnouncement = S['ProgrammeAnnouncementView'];
export type ProgrammeAnnouncementIn = Omit<S['ProgrammeAnnouncementIn'], '$schema'>;
export type MyScholarships = S['MyScholarships'];
export type MyScholarship = S['MyScholarship'];
export type PublicOrgPage = S['PublicOrgPage'];
export type PublicWinners = S['PublicWinners'];
export type ProgrammeRegistration = Omit<S['ProgrammeRegistration'], '$schema'>;
export type Registered = S['Registered'];
export type ProgrammeChange = Omit<S['Patch-api-v1-programmes-by-idRequest'], '$schema'>;
// Phase 2: selection, reviews, documents, scripts, renewals.
export type Selection = S['SelectionView'];
export type SelectionIn = Omit<S['Put-api-v1-programmes-by-id-selectionRequest'], '$schema'>;
export type RubricCriterion = S['RubricCriterion'];
export type ReviewSummary = S['Reviews'];
export type CandidateFilter = S['CandidateFilter'];
export type MoveIn = Omit<S['MoveIn'], '$schema'>;
export type MoveResult = S['MoveResult'];
export type ReviewQueue = S['ReviewQueue'];
export type Application = S['ApplicationView'];
export type ReviewOfKind = S['ReviewsOfKind'];
export type Review = S['ReviewView'];
export type ProgrammeDocument = S['ProgrammeDocument'];
export type WaitingDocument = S['WaitingDocument'];
export type Script = S['ScriptView'];
export type ScriptQuestion = S['ScriptQuestion'];
export type ScriptRow = S['ScriptRow'];
export type HandMarkIn = S['HandMarkIn'];
// Assisted marking (docs/theory.md, "Suggested marks").
export type MarkingKind = 'exam' | 'admission' | 'scholarship' | 'essay';
export type MarkingOverview = S['MarkingOverview'];
export type MarkingQuestion = S['MarkingQuestionView'];
export type MarkingScriptRow = S['MarkingScriptRow'];
export type MarkingGuide = S['Guide'];
export type GuidePoint = S['GuidePoint'];
export type EssayCriterion = S['EssayCriterion'];
export type MarkSuggestion = S['SuggestionView'];
export type MarkDecision = S['Decision'];
export type MarkingEvent = S['MarkingEventView'];
export type ScriptSuggestions = S['ScriptSuggestions'];
export type Renewal = S['RenewalView'];
export type RenewalDetail = S['RenewalDetail'];
export type RenewalScholar = S['RenewalScholar'];
export type RenewalDecision = Omit<S['Put-api-v1-programmes-by-id-renewals-by-rid-scholars-by-cidRequest'], '$schema'>;
export type MyApplication = S['MyApplication'];
export type FormDocument = S['FormDocument'];

// Inter-house events and the standings (docs/schools-and-results.md, "Houses").
export type HouseEvents = S['HouseEventsOutBody'];
export type HouseEvent = S['HouseEventView'];
export type HouseEventIn = Omit<S['HouseEventIn'], '$schema'>;
export type HouseScore = S['HouseScore'];
export type HouseStanding = S['Standing'];

// The gate: drop-off and pick-up (docs/schools-and-results.md, "The gate").
export type GateDay = S['GateDayOutBody'];
export type GateRecord = S['GateRecordView'];
export type GateIn = Omit<S['GateIn'], '$schema'>;
export type GateRosterEntry = S['GateRosterEntry'];

// School events (docs/schools-and-results.md, "School events"): galleries
// and documents, posted by the office for every member of the school.
export type SchoolEvent = S['SchoolEventView'];
export type SchoolEventDetail = S['SchoolEventOutBody'];
export type SchoolEventIn = Omit<S['SchoolEventIn'], '$schema'>;
export type EventFile = S['EventFileView'];

// A person's danitex ID and emails (docs/core.md, "Accounts and their
// emails"): their own account page, a learner's on Students, the People page.
export type AccountView = S['AccountView'];
export type EmailView = S['EmailView'];
export type StudentAccount = S['StudentAccountOutBody'];
export type MySchools = S['MySchoolsOutBody'];
// A school's request to link the person's account, waiting for them.
export type LinkRequest = S['LinkRequestView'];
// The same, as the school sees it waiting on a student's account sheet.
export type StudentLinkRequest = S['StudentLinkRequest'];

// The help desk (docs/helpdesk.md).
export type TicketList = S['TicketsOutBody'];
export type TicketRow = S['TicketRow'];
export type Ticket = S['TicketOutBody'];
export type ThreadMessage = S['ThreadMessage'];
export type ThreadFile = S['ThreadFile'];
// Tickets passed to a school and the help desk's notices (docs/helpdesk.md).
export type SchoolTicketList = S['SchoolTicketsOutBody'];
export type SchoolTicket = S['SchoolTicketOutBody'];
export type SchoolChatLine = S['SchoolChatLine'];
export type NoticeAddresses = S['NoticeAddressesOutBody'];
export type HelpDeskNotices = S['HelpDeskNoticesOutBody'];
export type HelpDeskNoticeStaff = S['HelpDeskNoticeStaffOutBody'];
export type InboxMessage = S['InboxMessage'];

// Invitations to make a sign-in (docs/schools-and-results.md, "Invitations").
export type SchoolInvite = S['InviteResult'];
export type PersonInvite = S['PersonInvite'];
export type StudentInvitations = S['StudentInvitationsBody'];
export type LinkedParent = S['LinkedParent'];
// The offer letters' emails, and sitting the test again.
export type LetterState = S['LetterState'];
export type BatchLetters = S['LettersOutBody'];
export type LetterPreview = S['LetterPreviewBody'];
export type Retakes = S['RetakesOutBody'];
export type RetakeGranted = S['Post-schools-admissions-id-retakesResponse'];
export type LiveChats = S['Get-api-v1-platform-helpdesk-liveResponse'];
export type ArticleRating = S['FeedbackRow'];

// The help centre and Ike (docs/help-centre.md).
export type HelpLibrary = S['HelpLibraryOutBody'];
export type HelpEntry = S['HelpEntryOut'];
export type HelpArticle = S['HelpArticlePageOutBody'];
export type HelpAnswer = S['HelpAskOutBody'];
export type HelpStatus = S['Get-api-v1-help-statusResponse'];
export type HelpPass = S['Post-api-v1-help-passResponse'];
export type HandoverOut = S['HandoverOutBody'];
export type ChatOut = S['ChatOutBody'];
export type LiveMessageOut = S['ChatMessage'];

// Theory practice (docs/theory.md).
export type TheoryList = S['TheoryListOutBody'];
// A graph question's worked parts (docs/theory.md, "Graph and table
// questions"). Go pointers the document does not mark nullable are null
// where a part is absent.
export type PublicWorked = Omit<S['PublicWorked'], 'graph' | 'table'> & {
  graph: (Omit<S['PublicWorkedGraph'], 'scale'> & { scale: S['PublicScale'] | null }) | null;
  table: S['PublicTable'] | null;
};
export type WorkedCheck = Omit<S['WorkedCheck'], 'graph' | 'table' | 'true_graph'> & {
  graph: S['WorkedGraphCheck'] | null;
  table: S['TableCheck'] | null;
  true_graph: S['TrueGraph'] | null;
};
export type Worked = S['Worked'];
export type WorkedCheckOut = Omit<S['WorkedCheckOutBody'], 'true_graph'> & { true_graph: S['TrueGraph'] | null };
export type TheoryQuestion = Omit<S['TheoryQuestionOut'], 'worked'> & { worked: PublicWorked | null };
export type TheoryMarked = Omit<S['TheoryMarked'], 'worked'> & { worked: WorkedCheck | null };

export type AISettings = S['AiSettingsOutBody'];
export type StaffTwoFactorSettings = S['StaffTwoFactorOutBody'];

// Fees: invoices and receipts, with no money through danitex (docs/fees.md).
export type FeeInvoice = S['FeeInvoiceView'];
export type FeeInvoiceDetail = S['FeeInvoiceDetail'];
export type FeePayment = S['FeePaymentView'];
export type FeeProof = S['FeeProofView'];
export type FeeProofRow = S['FeeProofRow'];
export type FeeLine = S['Line'];
export type FeeSettings = S['FeeSettingsOutBody'];
export type FeeInvoiceList = S['FeeListOutBody'];
export type FeesRaised = S['FeeRaiseOutBody'];
export type FeesReport = S['FeesReport'];
export type FeeReportRow = S['ReportRow'];
export type PaymentRecorded = S['PaymentRecordedBody'];
export type PayerView = S['PayerViewBody'];
export type MyFeeInvoice = S['FeeMine'];
export type PublicForm = S['PublicForm'];
export type Applied = S['Applied'];
export type ApplicantFee = S['ApplicantFeeOut'];
export type ApiKey = S['ApiKeyView'];
export type SchoolWebhook = S['HookOutBody'];
export type WebhookDelivery = S['DeliveryView'];
export type PaymentIn = { amount_kobo: number; paid_on: string; method: FeePayment['method']; reference?: string; proof_id?: number };
export type ProofIn = { amount_kobo: number; paid_on: string; method: FeePayment['method']; reference?: string; note?: string };
export type FeeClasses = S['Get-api-v1-schools-fees-classesResponse'];
export type FeeStudent = S['FeeStudent'];

// Mentoring for scholarship programmes (docs/mentoring.md).
export type MentoringOverview = S['MentoringOverviewOutBody'];
export type MentoringScholar = S['MentoringScholarView'];
export type MentorRow = S['MentorView'];
export type MentoringHistory = S['AssignmentHistoryView'];
export type MyMentoring = S['MyMentoringOutBody'];
export type MyMentoringItem = S['MyMentoringView'];
export type Mentorship = S['MentorshipView'];
export type MentoringMessages = S['MentoringMessagesOutBody'];
export type MentoringMessage = S['MentoringMessageView'];
export type Meeting = S['MeetingView'];
export type MeetingOne = S['MeetingOneView'];
export type MeetingIn = Omit<S['MeetingIn'], '$schema'>;
export type Pathway = S['PathwayView'];
export type PathwayStep = S['PathwayStepView'];
export type PersonBrief = S['PersonBrief'];

// "Report a problem" (docs/mentoring.md, "Reporting a problem";
// docs/schools-and-results.md, "Messages"): a scholar or mentor about their
// mentoring, a parent about their thread with the school, and the list the
// people who look after it work through.
export type ProblemReason = S['ReportIn']['reason'];
export type ProblemReportIn = Omit<S['ReportIn'], '$schema'>;
export type MentoringReportIn = Omit<S['MentoringReportInBody'], '$schema'>;
export type ReportMade = S['ReportMadeBody'];
export type ProblemReportRow = S['ProblemReportItem'];
export type ProblemReports = S['ProblemReportsOutBody'];
export type ProblemReport = Omit<S['ProblemReportView'], '$schema'>;
export type ReportedMessage = S['Message'];
export type ReportedMeeting = S['MeetingCopy'];

// Marking teams and moderation (docs/exams.md, "Marking teams").
export type MarkingTeam = S['TeamOutBody'];
export type MarkingTeamSettings = S['TeamSettings'];
export type MarkingQueue = S['QueueOutBody'];
export type MarkerScript = S['MarkerScriptOutBody'];
export type MarkerQuestion = MarkerScript['questions'] extends (infer Q)[] | null ? Q : never;
export type Moderation = S['ModerationOutBody'];
export type ModAnswer = S['ModAnswerOut'];
export type TeamReview = S['TeamReviewOutBody'];
export type MyMarkingExam = S['MyMarkingExamOut'];

// Live invigilation (docs/exams.md, "Live invigilation").
export type ExamNotice = S['ExamNoticeOut'];
export type ExamLive = S['LiveOutBody'];
export type Invigilators = S['InvigilatorsOutBody'];
export type InvigilatorIn = S['InvigilatorIn'];
export type RemoteIn = S['RemoteIn'];
export type RemoteView = S['RemoteView'];
export type LivePhoto = S['LivePhotoOut'];

// An intake's PIN slips to print (POST .../pin-slips): the test's facts and
// one slip per applicant, each with a PIN made now and shown once.
export interface ApplicantSlip { applicant_id: number; name: string; reference: string; pin: string; place: 'hall' | 'home'; where: string; how_to_sit: string }
export interface ApplicantSlips { title: string; opens_at: string; closes_at: string; minutes: number; link: string; slips: ApplicantSlip[] | null }
