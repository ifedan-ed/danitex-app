// The journey's drawing colours: the website's light theme
// (web/src/photosynthesis/photosynthesis.css and the virtual labs' stage in
// atlas.css), as plain values, since react-native-svg has no CSS. One set
// serves both schemes: every drawing sits on the Stage's warm paper
// (`stage`), light or dark, as a picture on paper would, so its colours
// (chlorophyll's green, the spectrum, iodine's blue-black) stay the science.
// Where the website mixes two colours with color-mix, `mix` does it here.

export const ps = {
  leaf: "#4f9d3a", leafDeep: "#2f6d22", leafLight: "#8cc96a", leafWhite: "#f4f1dc",
  leafPale: "#c9d9a4", leafBleached: "#efe8c9", vein: "#d9edc4",
  chloro: "#3e9a3a", chloroDeep: "#1f5e1d", thylakoid: "#2f8a35", stroma: "#e6f2c8", envelope: "#7cb35a",
  wall: "#8fb26a", sap: "#eaf3fb", cyto: "#f3f7e6", nucleus: "#b49ad6", cuticle: "#f0d98a",
  xylem: "#b98a54", phloem: "#d7b98c", air: "#f6fbff",
  sun: "#ffcf3a", sunInk: "#b98500", ray: "#f2b705",
  o2: "#4a8fe0", label: "#d63c8e", h: "#f2f2f2", co2: "#6b7280",
  atp: "#e5892b", nadph: "#7b5bd6", hplus: "#e04f5f", electron: "#ffd23f",
  starch: "#f7f3e6", starchOn: "#23204a", iodine: "#c98a2e", glucose: "#f2b33d",
  light: "#e7a50e", co2Line: "#2f7fd1", temp: "#d94a3a",
  soil: "#b98b5e", root: "#e3c9a0", pot: "#c7653c", flame: "#3d7cf0", ethanol: "#e7f3ff", ethanolGreen: "#8fcf6a",
  tile: "#ffffff", foil: "#c9ced6", naoh: "#cfe6ff", water: "#cfe7f6",
  // The stage the drawings sit on (atlas.css, the Textbook theme).
  stage: "#fbf9f4", stage2: "#f3eee4", stageBorder: "#e4ddd0", ink: "#2b2522", inkMuted: "#6b625c", halo: "#fbf9f4", lead: "#a39890",
  // The accent that marks what is chosen (the website's --accent in the Textbook theme).
  accent: "#1f6b4f", onAccent: "#ffffff",
};

/** a mixed toward b by t (0 is a, 1 is b), both #rrggbb: the website's color-mix. */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, "0"));
  return `#${out.join("")}`;
}

/** The darker edge the website gives a filled shape: its colour 45% toward black. */
export const edge = (c: string) => mix(c, "#000000", 0.45);
