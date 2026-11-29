// A YouTube video and a GIPHY GIF in a forum post (docs/forum.md#media):
// split from the text as the website and the server do, drawn in the
// thread (YouTube's privacy-enhanced player, loaded only when tapped and
// never started by itself; the GIF from GIPHY's own address), and links that
// only look like YouTube's refused by the video picker.
import { fireEvent, render, screen } from "@testing-library/react-native";

import { addLine, giphyUrl, splitEmbeds, youTubeLinkId } from "@/features/learn/embeds";
import { PostBody } from "@/features/learn/PostBody";
import { playerPage } from "@/features/learn/YouTubePlayer";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/api/client", () => ({ currentOrigin: () => "https://app.danitex.org", api: {} }));

const cards = { questions: {}, readings: {}, videos: {} } as unknown as Parameters<typeof PostBody>[0]["cards"];

test("youtube and gif lines split out, a bad id stays text, code is left alone", () => {
  expect(splitEmbeds("Watch\n{{youtube dQw4w9WgXcQ}}\n{{gif JIX9t2j0ZTN9S}}\n{{youtube nope1}}\n```\n{{gif JIX9t2j0ZTN9S}}\n```")).toEqual([
    { kind: "text", text: "Watch" },
    { kind: "youtube", id: "dQw4w9WgXcQ" },
    { kind: "gif", id: "JIX9t2j0ZTN9S" },
    { kind: "text", text: "{{youtube nope1}}\n```\n{{gif JIX9t2j0ZTN9S}}\n```" },
  ]);
  expect(addLine("Hello  ", "{{gif JIX9t2j0ZTN9S}}")).toBe("Hello\n\n{{gif JIX9t2j0ZTN9S}}\n");
});

test("a YouTube link is read as the server reads it, and look-alikes are not", () => {
  expect(youTubeLinkId("https://youtu.be/dQw4w9WgXcQ?si=x")).toBe("dQw4w9WgXcQ");
  expect(youTubeLinkId("https://www.youtube.com/watch?feature=share&v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  for (const bad of ["https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ", "https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com@evil.example/watch?v=dQw4w9WgXcQ", "https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ", "https://youtu.be/short"]) {
    expect(youTubeLinkId(bad)).toBeNull();
  }
});

test("the player loads only when tapped, from youtube-nocookie, without autoplay; the GIF from GIPHY", async () => {
  await render(<PostBody body={"Look:\n\n{{youtube dQw4w9WgXcQ}}\n\n{{gif JIX9t2j0ZTN9S}}"} cards={cards} />);
  expect(screen.queryByTestId("web-view")).toBeNull();
  await fireEvent.press(screen.getByTestId("youtube-dQw4w9WgXcQ"));
  const view = screen.getByTestId("web-view");
  const source = view.props.source as { html: string; baseUrl: string };
  expect(source.baseUrl).toBe("https://app.danitex.org");
  expect(source.html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?playsinline=1"');
  expect(source.html).not.toMatch(/autoplay/);
  expect(view.props.mediaPlaybackRequiresUserAction).toBe(true);
  expect(screen.getByTestId("gif-JIX9t2j0ZTN9S").props.source).toEqual([{ uri: giphyUrl("JIX9t2j0ZTN9S") }]);
  expect(playerPage("dQw4w9WgXcQ")).toContain("referrerpolicy=\"strict-origin-when-cross-origin\"");
});
