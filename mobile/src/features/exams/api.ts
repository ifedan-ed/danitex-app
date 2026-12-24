// A candidate's exam calls (docs/exams.md, "Sitting it"). Every one after
// the list carries X-Exam-Device, this phone's key (device.ts): the server
// binds the attempt to it and refuses the attempt from anywhere else.
import { api } from "@/api/client";
import { examCall } from "../../../../web/src/exams/delivery";
import type { ExamAnswerIn, ExamEventIn } from "./sitting";

const device = (key: string) => ({ "X-Exam-Device": key });
// The PINs alone: the consent and camera a remote exam's start carries are
// a browser's to send, since the app starts no exam that uses the camera.
type StartBody = { pin: string; exam_pin?: string };

export const exams = {
  mine: () => api.get("/api/v1/exams/mine"),
  /** The running (or last) attempt on this phone; 404 before the first start. */
  paper: (id: number, key: string) => api.get("/api/v1/exams/{id}/attempt", { params: { id }, headers: device(key) }),
  start: (id: number, key: string, body: StartBody) => api.post("/api/v1/exams/{id}/start", body, { params: { id }, headers: device(key) }),
  saveAnswers: (id: number, key: string, answers: ExamAnswerIn[]) =>
    examCall((signal) => api.post("/api/v1/exams/{id}/attempt/answers", { answers }, { params: { id }, headers: device(key), signal })),
  events: (id: number, key: string, events: ExamEventIn[]) =>
    examCall((signal) => api.post("/api/v1/exams/{id}/attempt/events", { events }, { params: { id }, headers: device(key), signal })),
  /** The light poll for the invigilator's messages, a pause, or an end
   * (live.ts); `after` is the newest message already shown. */
  live: (id: number, key: string, after: number) =>
    examCall((signal) => api.get("/api/v1/exams/{id}/attempt/live", { params: { id }, query: { after }, headers: device(key), signal })),
  /** A paper of timed sections: on to the next section, from the one left. */
  nextSection: (id: number, key: string, from: number) =>
    api.post("/api/v1/exams/{id}/attempt/next-section", { from }, { params: { id }, headers: device(key) }),
  /** One drawing in an answer (drawingOutbox.ts): saved under the key the
   * phone gave it, or removed. */
  saveDrawing: (id: number, key: string, questionId: number, drawing: string, body: { image: string; strokes: unknown; saved_at: string }) =>
    examCall((signal) => api.put("/api/v1/exams/{id}/attempt/questions/{question_id}/drawings/{key}", body,
      { params: { id, question_id: questionId, key: drawing }, headers: device(key), signal }), 20000),
  removeDrawing: (id: number, key: string, questionId: number, drawing: string) =>
    examCall((signal) => api.del("/api/v1/exams/{id}/attempt/questions/{question_id}/drawings/{key}", { params: { id, question_id: questionId, key: drawing }, headers: device(key), signal })),
  /** On the break after section `after`: start the next section now. */
  endBreak: (id: number, key: string, after: number) =>
    api.post("/api/v1/exams/{id}/attempt/end-break", { after }, { params: { id }, headers: device(key) }),
  submit: (id: number, key: string, ifTimeUp = false) =>
    examCall((signal) => api.post("/api/v1/exams/{id}/attempt/submit", undefined, { params: { id }, query: ifTimeUp ? { if_time_up: true } : undefined, headers: device(key), signal })),
  result: (id: number) => api.get("/api/v1/exams/{id}/result", { params: { id } }),
};

/** The react-query keys the exam screens share. */
export const examKeys = {
  mine: ["school", "exams", "mine"] as const,
  paper: (id: number) => ["school", "exams", "paper", id] as const,
  result: (id: number) => ["school", "exams", "result", id] as const,
};
