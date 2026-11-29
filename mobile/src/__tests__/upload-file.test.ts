// Files sent from the phone (lib/uploadFile.ts) go through the encoder the
// apps really use: expo/fetch's own body conversion, with Expo's FormData
// patch installed as the app's runtime installs it. The old React Native
// `{ uri, name, type }` part is shown failing there, as it did on the owner's
// iPhone (2026-11-27), so an Expo upgrade that changes either is caught here.
import { Platform } from "react-native";
import { normalizeBodyInitAsync } from "expo/src/winter/fetch/RequestUtils";

import { fileForm, filePart } from "@/lib/uploadFile";

// The phone's files, by address: what expo-file-system's File reads.
const mockDisk: Record<string, Uint8Array> = {
  "file:///cache/ImagePicker/8F1C.jpg": new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
  "file:///cache/recording-77.m4a": new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]),
};
const mockReads: string[] = [];
jest.mock("expo-file-system", () => ({
  File: class {
    uri: string;
    constructor(uri: string) { this.uri = uri; }
    async bytes() {
      mockReads.push(this.uri);
      const b = mockDisk[this.uri];
      if (!b) throw new Error(`Calling the 'bytes' function has failed: file at ${this.uri} does not exist`);
      return b;
    }
  },
}));

// The phone's FormData is React Native's, with Expo's patch on it (jest's
// own is Node's, which would turn the part into "[object Object]").
// jest-expo's set-up stands a mock in for the patch; Expo's own tests take
// the real one the same way (expo/src/winter/__tests__/FormData.test.ios.ts).
const { installFormDataPatch } = jest.requireActual("expo/src/winter/FormData");
const RNFormData = jest.requireActual("react-native/Libraries/Network/FormData").default as typeof FormData;
const nodeFormData = globalThis.FormData;
beforeAll(() => {
  globalThis.FormData = RNFormData;
  installFormDataPatch(RNFormData);
});
afterAll(() => { globalThis.FormData = nodeFormData; });
beforeEach(() => { mockReads.length = 0; });

/** The multipart body expo/fetch would send, as text (the bytes as latin1,
 * so they can be found in it), and its Content-Type. */
async function encoded(form: FormData): Promise<{ text: string; type: string; bytes: Uint8Array }> {
  const r = await normalizeBodyInitAsync(form as unknown as BodyInit);
  const bytes = r.body!;
  return { text: Array.from(bytes, (c) => String.fromCharCode(c)).join(""), type: String(r.overriddenHeaders?.[0]?.[1]), bytes };
}

test("a picture is sent with the name and type chosen, and its bytes", async () => {
  const form = await fileForm({ uri: "file:///cache/ImagePicker/8F1C.jpg", name: "page 3.jpg", type: "image/jpeg" });
  const { text, type } = await encoded(form);
  const boundary = type.match(/boundary=(.+)$/)![1];
  expect(type).toMatch(/^multipart\/form-data; boundary=/);
  expect(text).toContain(`--${boundary}\r\ncontent-disposition: form-data; name="file"; filename="page%203.jpg"\r\ncontent-type: image/jpeg\r\n\r\n`);
  expect(text).toContain("\xff\xd8\xff\xe0\x01\x02\x03\r\n");
  expect(text.endsWith(`--${boundary}--\r\n`)).toBe(true);
});

test("a spoken question keeps its .m4a name, which the speech model reads", async () => {
  const { text } = await encoded(await fileForm({ uri: "file:///cache/recording-77.m4a", name: "question.m4a", type: "audio/mp4" }));
  expect(text).toContain('filename="question.m4a"\r\ncontent-type: audio/mp4\r\n\r\n\x00\x00\x00 ftyp\r\n');
});

test("the bytes are read when the request is sent, not when the form is made", async () => {
  const form = await fileForm({ uri: "file:///cache/recording-77.m4a", name: "question.m4a", type: "audio/mp4" });
  expect(mockReads).toEqual([]);
  await encoded(form);
  expect(mockReads).toEqual(["file:///cache/recording-77.m4a"]);
});

test("a file that cannot be read fails the send with the file system's error", async () => {
  const form = await fileForm({ uri: "file:///cache/gone.jpg", name: "gone.jpg", type: "image/jpeg" });
  await expect(encoded(form)).rejects.toThrow(/does not exist/);
});

test("React Native's own {uri, name, type} part is what Expo's encoder refuses (the bug)", async () => {
  const form = new FormData();
  form.append("file", { uri: "file:///cache/ImagePicker/8F1C.jpg", name: "page.jpg", type: "image/jpeg" } as unknown as Blob);
  await expect(encoded(form)).rejects.toThrow("Unsupported FormDataPart implementation");
});

test("the part keeps its uri, so React Native's own fetch could send it too", () => {
  const p = filePart({ uri: "file:///a.jpg", name: "a.jpg", type: "image/jpeg" });
  expect(p).toMatchObject({ uri: "file:///a.jpg", name: "a.jpg", type: "image/jpeg" });
});

test("the web build sends the browser's Blob from the picker's blob: address", async () => {
  const blob = new Blob(["xyz"], { type: "image/png" });
  const fetched: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = jest.fn(async (u: RequestInfo | URL) => { fetched.push(String(u)); return { blob: async () => blob } as Response; }) as typeof fetch;
  const restore = jest.replaceProperty(Platform, "OS", "web");
  try {
    const form = await fileForm({ uri: "blob:https://app.danitex.org/1", name: "a.png", type: "image/png" });
    expect(fetched).toEqual(["blob:https://app.danitex.org/1"]);
    const entry = (form as unknown as { _parts: [string, Blob & { name?: string }][] })._parts[0];
    expect(entry[0]).toBe("file");
    expect(entry[1]).toBe(blob);
    expect(entry[1].name).toBe("a.png");
  } finally {
    restore.restore();
    globalThis.fetch = realFetch;
  }
});
