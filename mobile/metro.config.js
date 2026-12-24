// Metro, as Expo sets it up, plus folders outside the app, read as the
// website reads them so nothing is copied: the Body atlas's content
// (web/src/atlas/content, src/features/labs/atlas/systems.ts), the
// calculator's arithmetic and keys (web/src/calc, src/features/calc/logic.ts),
// what "Ask the tutor about this" asks (web/src/tutor/ask.ts,
// src/features/learn/askTutor.ts), a question's report reasons
// (web/src/prep/questionMeta.ts, src/features/prep/QuestionReport.tsx),
// a school role's words (web/src/account/words.ts, src/features/shared/MySchools.tsx),
// a forum notification's line and a forum name's rules (web/src/forum/rules.ts),
// the drawing pad's document (web/src/drawing/model.ts, src/features/drawing/model.ts),
// how written text's blank lines are tidied (web/src/text/blankLines.ts,
// src/lib/math/markdown.ts, src/components/MathText.tsx), and a lesson's
// worked-problem answer line and its headings' anchors (web/src/readings/worked.ts
// and markdown.ts, app/(app)/learn/lesson/[id].tsx), and a library book's
// reading times and the sentence under a tap (web/src/library/highlights.ts
// and readalong.ts, app/(app)/learn/book/*).
// A help article's "Updated" line and its Copy text (web/src/help/articleText.ts,
// app/(app)/help/article/[slug].tsx).
// The longest written answer and its box's counter (web/src/marking/limits.ts,
// src/features/exams/ExamQuestion.tsx, the theory and scholarship screens).
// Exam save ordering, request limits and submission messages (web/src/exams).
// The first frame in browsers on Linux (web/src/videos/player/firstFrame.ts).
// Each of those files imports nothing at run time outside its folder.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, "../web/src/atlas/content"),
  path.resolve(__dirname, "../web/src/calc"),
  path.resolve(__dirname, "../web/src/tutor"),
  path.resolve(__dirname, "../web/src/prep"),
  path.resolve(__dirname, "../web/src/account"),
  path.resolve(__dirname, "../web/src/forum"),
  path.resolve(__dirname, "../web/src/drawing"),
  path.resolve(__dirname, "../web/src/text"),
  path.resolve(__dirname, "../web/src/help"),
  path.resolve(__dirname, "../web/src/passage"),
  path.resolve(__dirname, "../web/src/readings"),
  path.resolve(__dirname, "../web/src/library"),
  path.resolve(__dirname, "../web/src/marking"),
  path.resolve(__dirname, "../web/src/exams"),
  path.resolve(__dirname, "../web/src/videos/player"),
];

// expo-sqlite's web build (the practicals' SQL steps, src/features/prep/
// sqlRun.ts) loads its database engine as a .wasm file, which Metro must
// treat as an asset to bundle (as expo-sqlite's own docs say). Only the web
// worker imports it, so the phone builds bundle nothing more.
if (!config.resolver.assetExts.includes("wasm")) config.resolver.assetExts.push("wasm");

module.exports = config;
