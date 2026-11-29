// The labs' progress stores, one per set under the website's own names
// (web/src/{photosynthesis,electricity,complabs}/progress.ts), made once so
// every screen of a set shares one cache.
import type { LabId } from "./computer/catalogue";
import type { LessonId } from "./electricity/lessons";
import type { PartId } from "./photosynthesis/parts";
import { progressStore } from "./progress";

export const photosynthesisProgress = progressStore<PartId>("photosynthesis");
export const electricityProgress = progressStore<LessonId>("electricity");
export const computerProgress = progressStore<LabId>("computer-labs");
