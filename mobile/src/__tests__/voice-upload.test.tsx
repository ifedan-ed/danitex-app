// The tutor's spoken question (features/learn/useVoice.ts): the recording
// is sent through lib/uploadFile.ts as question.m4a; a recorder that will
// not start is said, not a silent tap; and only a test build
// (EXPO_PUBLIC_E2E=1, the EAS walkthroughs, whose iPhone simulator has no
// microphone) stands its bundled clip in for the recording.
import { act, renderHook } from "@testing-library/react-native";

import { useVoice } from "@/features/learn/useVoice";

const mockRecorder = {
  uri: "file:///cache/recording-1.m4a" as string | null,
  prepareToRecordAsync: jest.fn(async () => {}),
  record: jest.fn(),
  stop: jest.fn(async () => {}),
};
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => {}),
  useAudioRecorder: () => mockRecorder,
}));
jest.mock("expo-asset", () => ({
  Asset: { fromModule: () => ({ downloadAsync: async () => ({ localUri: "file:///bundle/voice-sample.m4a" }) }) },
}));
const mockUploads: { path: string; form: FormData }[] = [];
jest.mock("@/api/client", () => ({
  api: { upload: jest.fn(async (path: string, form: FormData) => { mockUploads.push({ path, form }); return { text: "what is x" }; }) },
}));

// The phone's FormData (React Native's), which keeps the part as given;
// jest's own is Node's.
const nodeFormData = globalThis.FormData;
beforeAll(() => { globalThis.FormData = jest.requireActual("react-native/Libraries/Network/FormData").default; });
afterAll(() => { globalThis.FormData = nodeFormData; });

type Part = { uri: string; name: string; type: string };
const partOf = (form: FormData) => (form as unknown as { _parts: [string, Part][] })._parts[0];

beforeEach(() => {
  mockUploads.length = 0;
  mockRecorder.prepareToRecordAsync.mockReset().mockResolvedValue(undefined);
  mockRecorder.stop.mockClear();
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { delete process.env.EXPO_PUBLIC_E2E; jest.restoreAllMocks(); });

/** The hook, in a test build when `e2e`. */
async function load(e2e: boolean) {
  if (e2e) process.env.EXPO_PUBLIC_E2E = "1";
  const said: string[] = [];
  const heard: string[] = [];
  const hook = await renderHook(() => useVoice((t) => heard.push(t), (m) => said.push(m)));
  return { hook, said, heard };
}

test("a recording is sent as question.m4a and its words come back", async () => {
  const { hook, heard } = await load(false);
  await act(async () => { await hook.result.current.toggle(); });
  expect(hook.result.current.state).toBe("recording");
  await act(async () => { await hook.result.current.toggle(); });
  expect(mockRecorder.stop).toHaveBeenCalled();
  expect(mockUploads[0].path).toBe("/api/v1/tutor/transcribe");
  expect(partOf(mockUploads[0].form)).toEqual(["file", expect.objectContaining({ uri: "file:///cache/recording-1.m4a", name: "question.m4a", type: "audio/mp4" })]);
  expect(heard).toEqual(["what is x"]);
});

test("a recorder that will not start is said, and nothing is sent", async () => {
  mockRecorder.prepareToRecordAsync.mockRejectedValue(new Error("ERR_AUDIO_RECORDING"));
  const { hook, said } = await load(false);
  await act(async () => { await hook.result.current.toggle(); });
  expect(hook.result.current.state).toBe("idle");
  expect(said).toEqual(["The microphone could not start. Try again, or type your question."]);
  expect(mockUploads).toEqual([]);
});

test("a test build without a microphone sends its bundled clip the same way", async () => {
  mockRecorder.prepareToRecordAsync.mockRejectedValue(new Error("ERR_AUDIO_RECORDING"));
  const { hook, said } = await load(true);
  await act(async () => { await hook.result.current.toggle(); });
  expect(hook.result.current.state).toBe("recording");
  await act(async () => { await hook.result.current.toggle(); });
  expect(mockRecorder.stop).not.toHaveBeenCalled();
  expect(said).toEqual([]);
  expect(partOf(mockUploads[0].form)).toEqual(["file", expect.objectContaining({ uri: "file:///bundle/voice-sample.m4a", name: "question.m4a" })]);
});
