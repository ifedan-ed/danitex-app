import { attachLessonStream } from "@/features/learn/lessonStream.web";

const address = "https://media.example.invalid/lesson/master.m3u8";

function fixture(supported = true, paused = true, first?: Parameters<typeof attachLessonStream>[5]) {
  const events = new Map<string, () => void>();
  const handlers = new Map<string, (name: string, error?: { fatal: boolean }) => void>();
  const video = {
    paused, currentTime: 0, src: "", preload: "",
    addEventListener: (key: string, fn: () => void) => events.set(key, fn),
    removeEventListener: (key: string, fn: () => void) => { if (fn === events.get(key)) events.delete(key); },
    removeAttribute: jest.fn(),
  };
  const start = jest.fn();
  const destroy = jest.fn();
  const fail = jest.fn();
  const resume = jest.fn();
  const source = jest.fn();
  class Stream {
    static isSupported() { return supported; }
    static Events = { MANIFEST_PARSED: "ready", ERROR: "error" };
    startLoad = start;
    loadSource = source;
    attachMedia = jest.fn();
    destroy = destroy;
    on(name: string, fn: (name: string, error?: { fatal: boolean }) => void) { handlers.set(name, fn); }
  }
  const close = attachLessonStream(video as unknown as HTMLVideoElement, address, Stream as unknown as typeof import("hls.js").default, fail, resume, first);
  const ready = () => handlers.get("ready")!("ready");
  return { video, start, source, destroy, fail, resume, events, handlers, ready, close };
}

test("the browser can read the master without fetching any movie until Play", () => {
  const f = fixture();
  expect(f.source).toHaveBeenCalledWith(address);
  f.ready();
  expect(f.start).not.toHaveBeenCalled();
  f.events.get("play")!();
  f.events.get("play")!();
  expect(f.start).toHaveBeenCalledTimes(1);
  expect(f.start).toHaveBeenCalledWith(-1);
  f.close();
  expect(f.events.size).toBe(0);
  expect(f.destroy).toHaveBeenCalledTimes(1);
});

test("an early Play and seek start once from the requested time", () => {
  const f = fixture();
  f.video.paused = false;
  f.events.get("play")!();
  f.video.currentTime = 42;
  f.events.get("seeking")!();
  expect(f.start).not.toHaveBeenCalled();
  f.ready();
  expect(f.start).toHaveBeenCalledTimes(1);
  expect(f.start).toHaveBeenCalledWith(42);
  f.close();
});

test("pausing before the master arrives leaves the film stopped", () => {
  const f = fixture();
  f.video.paused = false;
  f.events.get("play")!();
  f.video.paused = true;
  f.ready();
  expect(f.start).not.toHaveBeenCalled();
  f.close();
});

test("the retry notice is reserved for a fatal stream error", () => {
  const f = fixture();
  f.handlers.get("error")!("error", { fatal: false });
  expect(f.fail).not.toHaveBeenCalled();
  f.handlers.get("error")!("error", { fatal: true });
  expect(f.fail).toHaveBeenCalledTimes(1);
  f.close();
});

test("without Media Source the browser gets the master and releases it on close", () => {
  const f = fixture(false);
  expect(f.video.preload).toBe("none");
  expect(f.video.src).toBe(address);
  expect(f.source).not.toHaveBeenCalled();
  expect(f.resume).not.toHaveBeenCalled();
  f.close();
  expect(f.video.removeAttribute).toHaveBeenCalledWith("src");
});

test("the browser's own HLS player honours a press before it received the playlist", () => {
  const f = fixture(false, false);
  expect(f.video.src).toBe(address);
  expect(f.resume).toHaveBeenCalledTimes(1);
  f.close();
});

test("Linux WebKit gets a way to ask for the first frame once the playlist is ready", () => {
  const ready = jest.fn<void, [() => void]>();
  const f = fixture(true, true, { ready, prepare: jest.fn(), stop: jest.fn() });
  expect(ready).not.toHaveBeenCalled();
  f.ready();
  expect(f.start).not.toHaveBeenCalled();
  // A press starts loading with the player still paused. A play event
  // after the first frame must not start a second request.
  ready.mock.calls[0]![0]();
  expect(f.video.paused).toBe(true);
  f.events.get("play")!();
  expect(f.start).toHaveBeenCalledTimes(1);
  f.close();
});
