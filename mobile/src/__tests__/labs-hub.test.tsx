// The Virtual labs home and what it is built on: the bank's labs grouped by
// subject with their card titles, the progress store's rules (the
// website's), the four tracks with how far the learner has got, and a
// science lab's row starting a session of that one practical.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";

import VirtualLabs from "@/app/(app)/learn/labs";
import ScienceLabs from "@/app/(app)/learn/labs/science";
import { labs as computerLabs } from "@/features/labs/computer/catalogue";
import { labsBySubject, type LabPractical } from "@/features/labs/kinds";
import { after, progressStore, stateOf } from "@/features/labs/progress";

const mockPost = jest.fn(async (_path: string, body: unknown) => ({ id: 77, body }));
const mockLabs: LabPractical[] = [
  { kind: "pendulum", title: "", name: "To find g", question_id: 1, subject: "Physics", subject_id: 10, subject_slug: "physics", topic: "Oscillations" },
  { kind: "titration", title: "", name: "To find the concentration of B", question_id: 2, subject: "Chemistry", subject_id: 11, subject_slug: "chemistry", topic: null },
  { kind: "titration", title: "", name: "To find the concentration of B", question_id: 3, subject: "Chemistry", subject_id: 11, subject_slug: "chemistry", topic: null },
  { kind: "new_kind", title: "", name: "A bench this app does not know", question_id: 4, subject: "Physics", subject_id: 10, subject_slug: "physics", topic: null },
] as LabPractical[];

jest.mock("@/api/client", () => ({
  api: {
    get: jest.fn(async (path: string) => (path === "/api/v1/prep/labs" ? mockLabs : { id: 5, name: "Tolu" })),
    post: (path: string, body: unknown) => mockPost(path, body),
  },
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("@/features/labs/atlas/systems", () => ({ systems: [{ id: "circulatory", name: "Circulatory system" }, { id: "excretory", name: "Excretory system" }] }));
jest.mock("@/features/labs/stores", () => ({
  photosynthesisProgress: { use: () => ({ progress: { leaf: { rounds: 1, checks: 0, mastered: null } }, record: jest.fn() }) },
  electricityProgress: { use: () => ({ progress: { basics: { rounds: 2, checks: 1, mastered: "2026-11-12T10:00:00Z" } }, record: jest.fn() }) },
  computerProgress: { use: () => ({ progress: {}, record: jest.fn() }) },
}));

function wrap(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

test("labs are grouped by subject, titled by their own title or their kind, and two untitled alike told apart as sets", () => {
  // Two practicals on one bench, each with its own title, in no topic
  // (topic and topic_id null, as the API sends them).
  const titled: LabPractical[] = [
    { kind: "calorimetry", title: "Calorimetry: latent heat of fusion of ice", name: "To find l", question_id: 5, subject: "Physics", subject_id: 10, subject_slug: "physics", topic: null, topic_id: null },
    { kind: "calorimetry", title: "Calorimetry: specific heat of copper by mixtures", name: "To find c", question_id: 6, subject: "Physics", subject_id: 10, subject_slug: "physics", topic: null, topic_id: null },
  ];
  const groups = labsBySubject([mockLabs[0], ...titled, ...mockLabs.slice(1)]);
  expect(groups.map((g) => [g.subject, g.labs.map((l) => l.title)])).toEqual([
    ["Physics", ["The simple pendulum", "Calorimetry: latent heat of fusion of ice", "Calorimetry: specific heat of copper by mixtures", "A bench this app does not know"]],
    ["Chemistry", ["Acid–base titration, set 1", "Acid–base titration, set 2"]],
  ]);
});

test("progress follows the website's rules: rounds count, mastery once reached stays", async () => {
  const now = new Date("2026-11-12T09:00:00Z");
  let p = after(undefined, { kind: "practice" }, now);
  expect(p).toEqual({ rounds: 1, checks: 0, mastered: null });
  expect(stateOf(p)).toBe("started");
  p = after(p, { kind: "check", passed: true }, now);
  p = after(p, { kind: "check", passed: false }, new Date("2026-11-13T09:00:00Z"));
  expect(p).toEqual({ rounds: 1, checks: 2, mastered: now.toISOString() });
  expect(stateOf(p)).toBe("mastered");

  // Kept per person, read back from the store, a corrupt entry starting again.
  const kept = new Map<string, string>();
  const store = { getItem: async (k: string) => kept.get(k) ?? null, setItem: async (k: string, v: string) => { kept.set(k, v); }, removeItem: async (k: string) => { kept.delete(k); } };
  const a = progressStore<"x" | "y">("test", store);
  await a.save(5, "x", { kind: "practice" }, now);
  expect(JSON.parse(kept.get("danitex.test.5")!)).toEqual({ x: { rounds: 1, checks: 0, mastered: null } });
  const b = progressStore<"x" | "y">("test", store);
  expect(await b.read(5)).toEqual({ x: { rounds: 1, checks: 0, mastered: null } });
  expect(await b.read(6)).toEqual({});
  kept.set("danitex.test.7", "{not json");
  expect(await b.read(7)).toEqual({});
});

test("the home shows what each track holds and how far the learner has got", async () => {
  await render(wrap(<VirtualLabs />));
  expect(await screen.findByText("4 labs in Physics and Chemistry")).toBeTruthy();
  expect(screen.getByText("1 of 8 stops done")).toBeTruthy();
  expect(screen.getByText("1 of 6 lessons mastered")).toBeTruthy();
  // Out of every computer lab in the catalogue, as the website counts them
  // (web/src/learn/VirtualLabsPage.tsx); a fixed 11 went stale when the
  // catalogue grew to 18, so the count is read from the catalogue itself.
  expect(screen.getByText(`0 of ${computerLabs.length} mastered`)).toBeTruthy();
  expect(screen.getByText("2 systems: circulatory, excretory")).toBeTruthy();
});

test("the science labs are listed by subject, and a row opens its bench as a session of it", async () => {
  await render(wrap(<ScienceLabs />));
  expect(await screen.findByText("Physics  ·  2")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Open the bench: Acid–base titration, set 2"));
  expect(mockPost).toHaveBeenCalledWith("/api/v1/prep/sessions", { practical_id: 3 });
});
