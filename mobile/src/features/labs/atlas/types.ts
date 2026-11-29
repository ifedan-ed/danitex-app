// Copied from web/src/atlas/types.ts (the Body atlas's content format); keep
// the two in step. The content itself is not copied: systems.ts reads the
// website's own JSON files.

// The Body Atlas's content format (docs/labs-and-atlas.md). A system is one
// JSON file under content/: its guide (how it works, in cards), and
// figures drawn as data, so the web app (SVG) and a mobile app
// (react-native-svg) draw the same file.
// Colours are named, never given: the client maps each name to a colour
// for the light and the dark theme. Ids are lowercase words joined by
// hyphens, as the server holds them (internal/atlas ValidID).

export interface AtlasSystem {
  format: 1;
  id: string;
  // The content release, kept with a learner's quiz results.
  version: string;
  name: string;
  summary: string;
  // How the system works, cut to be read a piece at a time (the labs'
  // guide, docs/labs-and-atlas.md "The guide"): sections of short cards.
  guide: AtlasGuide;
  figures: AtlasFigure[];
  // Every picture or drawing taken from elsewhere; empty when all of it
  // was drawn for danitex.
  credits: AtlasCredit[];
}

// A system's write-up as a learner meets it: a few sections in order, each
// a handful of cards of one idea each and a quick check at its end, and the
// words a learner may not know with their meanings. Plain data, so the web
// app and the phone app read the same file (docs/labs-and-atlas.md).
export interface AtlasGuide {
  sections: AtlasSection[];
  // Matched in the cards' text as whole words (and plurals), the longest
  // first; the same shape as a lab guide's terms, so the labs' TermText
  // draws them.
  terms: AtlasTerm[];
}

export interface AtlasTerm { term: string; means: string }

export interface AtlasSection {
  // Lowercase words joined by hyphens, unique in the system: an address
  // for the section (a link from a part's card opens it).
  id: string;
  title: string;
  cards: AtlasCard[];
  // One or two questions on the section's cards, answered at its end.
  check: AtlasCheck[];
}

export interface AtlasCard {
  title: string;
  // Two to four sentences: one idea.
  text: string;
  // Words in `text` that name a part drawn in this system: each becomes a
  // link that shows the part on its figure. `words` occurs in `text`
  // exactly as written (any case); `part` is the part's id.
  links?: AtlasLink[];
  // Where examiners' reports say candidates go wrong: a tip for what earns
  // the mark, a mistake for what loses it. One at most to a card.
  callout?: { kind: 'tip' | 'mistake'; text: string };
}

export interface AtlasLink { words: string; part: string }

export interface AtlasCheck {
  ask: string;
  // Three or four answers; `answer` is the index of the right one.
  options: string[];
  answer: number;
  // Why the right answer is right, shown once the learner has chosen.
  why: string;
}

export interface AtlasCredit {
  title: string;
  author: string;
  source_url: string;
  licence: string;
  licence_url: string;
  changes?: string;
}

export interface AtlasFigure {
  id: string;
  name: string;
  caption: string;
  // The drawing's own width and height; every coordinate is in these units.
  size: [number, number];
  // The wide layout, with names written beside the drawing: the drawing is
  // moved `offset` to the right; names on the left end at `left`, names on
  // the right start at `right`.
  labels: { left: number; right: number; offset: number };
  layers: AtlasLayer[];
  shapes: AtlasShape[];
  flows: AtlasFlow[];
  // A few words written on the drawing itself (O₂, CO₂): never a part's name,
  // since they stay on in the quiz.
  words?: AtlasWord[];
  parts: AtlasPart[];
}

export interface AtlasLayer {
  id: string;
  name: string;
  // A layer that moves (blood flow): still for anyone who asks for less motion.
  moving?: boolean;
}

// The named colours, each defined for both themes in atlas.css. A name says
// what is drawn, not which colour it is: `mixed` is blood giving up its
// oxygen in a capillary, `fluid` a filtrate or urine, `lymph` a lacteal,
// `clear-fluid` the eye's humours, the ear's fluids and the amniotic fluid,
// `fibrous` a tendon or ligament, and the four hormones (`fsh`, `lh`,
// `oestrogen`, `progesterone`) the menstrual cycle's curves; a reflex arc's
// sensory neurone is `nerve`, its relay and motor neurones their own;
// `light` a ray of light (a flow, so its arrows travel), `glass` a
// spectacle lens, `insulin` and `glucagon` the two hormones of the
// blood-glucose loop and `glucose` its sugar; `pathogen` a germ (and the
// bacteria of dental plaque), `antigen` the marker on its surface,
// `antibody` what a lymphocyte makes against it, `toxin` its poison,
// `decay` a carious cavity and `pus` an abscess.
export const atlasFills = [
  'muscle', 'muscle-deep', 'cavity', 'oxygenated', 'deoxygenated', 'mixed',
  'tissue', 'tissue-deep', 'lining', 'bone', 'cartilage', 'enamel', 'dentine', 'fat', 'nerve', 'lymph',
  'air', 'fluid', 'liver', 'bile', 'gland', 'skin', 'skin-deep', 'keratin', 'cell', 'nucleus', 'plasma', 'mucus', 'ink',
  'grey-matter', 'white-matter', 'myelin', 'pigment', 'lens', 'clear-fluid', 'fibrous', 'marrow',
  'fsh', 'lh', 'oestrogen', 'progesterone', 'relay-neurone', 'motor-neurone',
  'light', 'glass', 'insulin', 'glucagon', 'glucose',
  'pathogen', 'antigen', 'antibody', 'toxin', 'decay', 'pus',
] as const;
export type AtlasFill = (typeof atlasFills)[number];

// One drawn shape, in SVG path data (M, L, C, Q, A, Z). A filled outline;
// or with `tube`, a vessel that wide along the path; or with `line`, a
// stroke that wide, in the colour `fill` names (without one, the pale
// stroke of a valve's flaps). `part` ties it to the part it shows.
export interface AtlasShape {
  layer: string;
  part?: string;
  d: string;
  fill?: AtlasFill;
  tube?: number;
  line?: number;
  // false: no outline (a join between two shapes).
  edge?: boolean;
}

// A path blood (or a gas, or a filtrate) moves along, drawn as moving dashes with an arrow at its end.
// `fill` colours the dashes (oxygen red, carbon dioxide blue) where white
// would not show.
export interface AtlasFlow { layer: string; d: string; fill?: AtlasFill }

export interface AtlasWord { layer: string; at: [number, number]; text: string }

export interface AtlasPart {
  id: string;
  name: string;
  layer: string;
  // Where on the drawing the part is pointed at.
  at: [number, number];
  // The wide layout: which side its name is written, and how far down.
  side: 'left' | 'right';
  y: number;
  note: string;
  // The question a flashcard asks about it.
  ask: string;
}
