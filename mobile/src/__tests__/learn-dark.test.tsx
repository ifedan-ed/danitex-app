// Dark mode in Learn (lessons, the tutor, the forum's posts, videos and a
// library book's highlights): under a dark scheme the screens take the dark
// palette's tokens, pictures stay on white paper, a video keeps its black
// stage, the highlighter's washes are lifted so they still show on the dark
// card with the text over them readable, and light keeps its values.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react-native";

import type { Video } from "@/api/learn";
import { HighlightItem } from "@/features/learn/HighlightList";
import { COLOURS, edge, swatches, type Highlight } from "@/features/learn/highlights";
import { PostBody } from "@/features/learn/PostBody";
import { ReadingView } from "@/features/learn/ReadingView";
import { TutorPartView } from "@/features/learn/TutorParts";
import { VideoCard } from "@/features/learn/VideoCard";
import { VideoPlayer } from "@/features/learn/VideoPlayer";
import { BrandProvider } from "@/lib/brand";
import { contrast, mix, palettes, SchemeProvider, type Scheme } from "@/lib/theme";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("expo-audio", () => ({ useAudioPlayer: () => ({}), useAudioPlayerStatus: () => ({ playing: false, currentTime: 0, duration: 0 }) }));
jest.mock("expo-video", () => ({ useVideoPlayer: () => ({}), VideoView: () => null }));
jest.mock("expo", () => ({ ...jest.requireActual("expo"), useEventListener: () => {} }));
jest.mock("@react-native-community/netinfo", () => ({ fetch: async () => ({ type: "wifi" }) }));
// Nothing here reaches the API: a read never answers, so the video stays loading.
jest.mock("@/api/client", () => ({
  ...jest.requireActual("@/api/client"),
  api: { get: () => new Promise(() => {}), put: jest.fn(), del: jest.fn(), post: jest.fn() },
}));

function inScheme(scheme: Scheme, children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <SchemeProvider scheme={scheme}>
      <BrandProvider colour={null}>
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
      </BrandProvider>
    </SchemeProvider>
  );
}

/** An rgba() wash laid over a solid #rrggbb ground, as the eye sees it. */
function over(wash: string, ground: string): string {
  const m = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(wash.replace(/\s/g, ""));
  if (!m) throw new Error(`not a wash: ${wash}`);
  const hex = `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
  return mix(ground, hex, Number(m[4]));
}

const mark: Highlight = {
  id: 7, colour: "yellow", quote: "built, piece by piece", note: null, chapter_index: 0,
  anchor: { start_block: 0, start_word: 0, end_block: 0, end_word: 3 }, created_at: "", updated_at: "",
} as unknown as Highlight;

describe("highlights on a dark card", () => {
  it("every wash shows on the card and the text over it reads, in both schemes", () => {
    for (const scheme of ["light", "dark"] as const) {
      const p = palettes[scheme];
      for (const c of COLOURS) {
        const ground = over(swatches[scheme][c], p.card);
        expect(contrast(p.text, ground)).toBeGreaterThanOrEqual(4.5);
        // A wash that changed the card by nothing would be no highlight.
        expect(contrast(ground, p.card)).toBeGreaterThan(1.15);
        // The colour's edge is a mark, not text: 3:1 against the dark card.
        // (Light keeps the website's edges as they were; yellow is paler there.)
        if (scheme === "dark") expect(contrast(edge[c], p.card)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("light keeps the website's washes as they were", () => {
    expect(swatches.light.yellow).toBe("rgba(250,204,21,0.36)");
    expect(swatches.light.blue).toBe("rgba(56,152,236,0.26)");
  });

  it("a highlight's card, its dots and its words take the dark tokens", async () => {
    await render(inScheme("dark", <HighlightItem m={mark} slug="the-mole" />));
    expect(screen.getByTestId("highlight-7")).toHaveStyle({ backgroundColor: palettes.dark.card });
    expect(screen.getByLabelText("Yellow highlight")).toHaveStyle({ backgroundColor: swatches.dark.yellow });
    expect(screen.getByText("built, piece by piece")).toHaveStyle({ color: palettes.dark.text });
  });
});

describe("a lesson, the tutor and a post in dark", () => {
  it("a lesson's words and code take the dark text", async () => {
    await render(inScheme("dark", <ReadingView body={"Momentum is conserved.\n\n```\nm1*v1 = m2*v2\n```"} />));
    expect(screen.getByText("Momentum is conserved.")).toHaveStyle({ color: palettes.dark.text });
    expect(screen.getByText("m1*v1 = m2*v2")).toHaveStyle({ color: palettes.dark.text });
  });

  it("a lesson's picture the tutor showed stays on white paper, its caption readable there", async () => {
    await render(inScheme("dark", <TutorPartView part={{ type: "picture", url: "https://x/p.png", alt: "A lever", lesson_id: 3, title: "Levers" } as never} />));
    expect(screen.getByTestId("tutor-picture")).toHaveStyle({ backgroundColor: palettes.dark.paper });
    const caption = screen.getByText(/from the lesson/);
    expect(caption).toHaveStyle({ color: palettes.light.muted });
    expect(contrast(palettes.light.muted, palettes.dark.paper)).toBeGreaterThanOrEqual(4.5);
    // The lesson's link, in the dark brand's light green, would not read on
    // white: it takes the paper's ink instead.
    expect(screen.getByText("Levers")).toHaveStyle({ color: palettes.dark.paperInk });
  });

  it("the link keeps the brand's colour in light", async () => {
    await render(inScheme("light", <TutorPartView part={{ type: "picture", url: "https://x/p.png", alt: "A lever", lesson_id: 3, title: "Levers" } as never} />));
    expect(screen.getByText("Levers")).toHaveStyle({ color: palettes.light.primary });
  });

  it("a tutor's card about a video takes the dark text", async () => {
    await render(inScheme("dark", <TutorPartView part={{ type: "video", title: "Projectiles", topic: "Motion", video_id: 4 } as never} />));
    expect(screen.getByText("Motion")).toHaveStyle({ color: palettes.dark.muted });
  });

  it("a post's card for something gone sits on the dark well", async () => {
    await render(inScheme("dark", <PostBody body={"See this one.\n\n{{video 9}}"} cards={{ questions: {}, readings: {}, videos: {} } as never} />));
    expect(screen.getByText("This video is not available any more.")).toHaveStyle({ color: palettes.dark.muted });
  });
});

describe("videos in dark", () => {
  const video = { id: 4, title: "Projectiles", topic_name: "Motion", duration_seconds: 125, captions: [] } as unknown as Video;

  it("a video's card follows the theme around its drawn frame", async () => {
    await render(inScheme("dark", <VideoCard video={video} />));
    expect(screen.getByText("Projectiles")).toHaveStyle({ color: palettes.dark.text });
    expect(screen.getByText("Motion")).toHaveStyle({ color: palettes.dark.muted });
  });

  it("the player keeps its black stage in dark", async () => {
    await render(inScheme("dark", <VideoPlayer id={4} inline />));
    expect(screen.getByTestId("video-loading")).toHaveStyle({ backgroundColor: "#000" });
  });
});
