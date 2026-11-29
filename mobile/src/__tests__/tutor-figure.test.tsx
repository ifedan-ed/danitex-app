// The tutor's drawings: a graph from plot_function is a PNG, a molecule or
// diagram an SVG, both inside the message with no size. The app draws each
// at its own shape, read from the picture's first bytes, and names it for
// screen readers by what it shows.
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { TutorPartView } from "@/features/learn/TutorParts";
import { figureRatio, pngRatio, svgFromBase64, svgRatio } from "@/features/learn/tutorFigure";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
// A learner's sound clip plays through expo-audio (TutorParts); no clip here.
jest.mock("expo-audio", () => ({ useAudioPlayer: () => ({}), useAudioPlayerStatus: () => ({ playing: false, currentTime: 0, duration: 0 }) }));

/** A PNG's signature and IHDR chunk for a picture of w x h, base64, as matplotlib's begins. */
function pngHead(w: number, h: number): string {
  const b = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
  for (const n of [w, h]) b.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  // Bit depth, colour type and the rest of IHDR, then some of the picture.
  b.push(8, 6, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7);
  return btoa(String.fromCharCode(...b));
}

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));

describe("the shape of a tutor's picture", () => {
  it("reads a PNG's width and height from its header", () => {
    expect(pngRatio(pngHead(560, 420))).toBeCloseTo(4 / 3);
    expect(pngRatio(pngHead(300, 600))).toBeCloseTo(0.5);
    // Sizes past 2^31 would turn negative with plain bit shifts.
    expect(pngRatio(pngHead(0x90000000, 0x90000000))).toBe(1);
  });

  it("refuses what is not a PNG", () => {
    expect(pngRatio(b64("<svg/>"))).toBeNull();
    expect(pngRatio("!!not base64!!")).toBeNull();
    expect(pngRatio(pngHead(0, 100))).toBeNull();
  });

  it("reads an SVG's root viewBox, else its width and height", () => {
    expect(svgRatio('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 320"><marker viewBox="0 0 10 50"/></svg>')).toBe(2);
    expect(svgRatio('<svg width="300px" height="400px"></svg>')).toBeCloseTo(0.75);
    expect(svgRatio('<svg width="100%" height="100%"></svg>')).toBeNull();
  });

  it("keeps a strange shape within bounds, and falls back to 4:3 when the picture does not say", () => {
    expect(figureRatio("image/png", pngHead(5000, 100))).toBe(3);
    expect(figureRatio("image/svg+xml", b64('<svg viewBox="0 0 10 100"></svg>'))).toBe(0.5);
    expect(figureRatio("image/svg+xml", b64("<svg></svg>"))).toBeCloseTo(4 / 3);
    expect(figureRatio("image/gif", "R0lGOD")).toBeCloseTo(4 / 3);
  });

  it("decodes an SVG's UTF-8 labels", () => {
    expect(svgFromBase64(b64("<svg><text>θ = 30°</text></svg>"))).toContain("θ = 30°");
    expect(svgFromBase64("%%%")).toBe("");
  });
});

describe("a drawn graph in the chat", () => {
  it("shows the PNG at its own shape, named and captioned by what it shows", async () => {
    const alt = "Graph of y = x**2 for x from -10 to 10";
    await render(<TutorPartView part={{ type: "image", mime: "image/png", data: pngHead(800, 400), alt }} />);
    const img = screen.getByLabelText(alt);
    expect(StyleSheet.flatten(img.props.style).aspectRatio).toBe(2);
    expect(screen.getByText(alt)).toBeTruthy();
  });

  it("draws an SVG diagram natively at its viewBox's shape", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><circle cx="50" cy="50" r="40" fill="#1f6b4f"/></svg>';
    await render(<TutorPartView part={{ type: "image", mime: "image/svg+xml", data: b64(svg), alt: "A circle" }} />);
    const box = screen.getByLabelText("A circle");
    expect(StyleSheet.flatten(box.props.style).aspectRatio).toBe(2);
  });

  it("shows nothing for a picture type it cannot draw", async () => {
    await render(<TutorPartView part={{ type: "image", mime: "image/gif", data: "R0lGOD", alt: "A gif" }} />);
    expect(screen.queryByLabelText("A gif")).toBeNull();
  });
});
