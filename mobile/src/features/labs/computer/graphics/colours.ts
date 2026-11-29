// Copied from web/src/complabs/graphics/colours.ts; keep the two in step.
// The graphics lab's colours: one small palette shared by the paint
// program (each pixel holds one of these) and the drawing program (each
// shape's fill and outline is one of these). A task names a colour in the
// learner's words ("green"), so the palette is named, and the names are
// what is checked. The hex values are the paper's, the same in a light and
// a dark theme: a picture is a picture, as a slide is white on a projector.

export type Colour = 'white' | 'black' | 'red' | 'green' | 'blue' | 'yellow' | 'orange' | 'purple' | 'brown' | 'grey' | 'sky' | 'pink';

export const colours: readonly Colour[] = ['black', 'white', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'brown', 'grey', 'sky', 'pink'];

// Nigeria's flag green, not a web green: the lab paints the flag.
export const hex: Record<Colour, string> = {
  white: '#ffffff', black: '#1b1f22', red: '#d6312b', green: '#008751', blue: '#1f5fbf', yellow: '#f7c600',
  orange: '#f07d1a', purple: '#7a43b6', brown: '#8a5a2b', grey: '#9aa3a9', sky: '#7cc4ef', pink: '#f29bbf',
};

export const colourName: Record<Colour, string> = {
  white: 'white', black: 'black', red: 'red', green: 'green', blue: 'blue', yellow: 'yellow',
  orange: 'orange', purple: 'purple', brown: 'brown', grey: 'grey', sky: 'sky blue', pink: 'pink',
};

// One letter for each colour, so a picture can be written in the source as
// rows of letters ("GGWWGG") and read at a glance. '.' is white.
export const letter: Record<string, Colour> = {
  '.': 'white', K: 'black', R: 'red', G: 'green', B: 'blue', Y: 'yellow', O: 'orange', P: 'purple', N: 'brown', A: 'grey', S: 'sky', I: 'pink',
};
