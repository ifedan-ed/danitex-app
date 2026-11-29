// Copied from web/src/complabs/slides/deck.ts; keep the two in step.
// The presentation lab's deck: slides with a layout, text in its
// placeholders, a picture, a transition; the order of the slides; and the
// slide show. Every operation returns a new deck. No React here.

import type { Cond, LabTask } from '../task';

export type Layout = 'title' | 'content' | 'two' | 'picture' | 'title-only' | 'blank';
export const layouts: Record<Layout, { name: string; holds: string }> = {
  title: { name: 'Title Slide', holds: 'a title and a subtitle: for the first slide' },
  content: { name: 'Title and Content', holds: 'a title and a list of points' },
  two: { name: 'Two Content', holds: 'a title, a list of points on the left and a picture on the right' },
  picture: { name: 'Picture with Caption', holds: 'a large picture, with the title as its caption' },
  'title-only': { name: 'Title Only', holds: 'a title and nothing else' },
  blank: { name: 'Blank', holds: 'nothing: no placeholders at all' },
};
// What each layout has a placeholder for.
export const has = (l: Layout) => ({
  title: l !== 'blank', subtitle: l === 'title', bullets: l === 'content' || l === 'two', picture: l === 'two' || l === 'picture',
});

export type Picture = 'school' | 'computer' | 'chart' | 'globe' | 'book';
export const pictures: Record<Picture, string> = { school: 'School building.jpg', computer: 'Computer.jpg', chart: 'Bar chart.png', globe: 'Globe.jpg', book: 'Books.jpg' };

export type Transition = 'none' | 'fade' | 'push' | 'wipe';
export const transitions: Record<Transition, string> = { none: 'None', fade: 'Fade', push: 'Push', wipe: 'Wipe' };

export interface Slide {
  id: number;
  layout: Layout;
  title: string;
  subtitle: string;
  // The points of the list, one to a line.
  bullets: string;
  picture: Picture | null;
  // How this slide comes on in the show.
  transition: Transition;
}

export interface Deck {
  slides: readonly Slide[];
  // The slide being worked on (its place, from 0).
  current: number;
  view: 'normal' | 'sorter';
  // The slide on the screen while the show runs; `slides.length` is the black screen at the end.
  show: number | null;
  // True once a show begun at the first slide has gone through every slide to the end, with nothing changed since.
  ranToEnd: boolean;
  // Where the running show began.
  from: number;
  nextId: number;
}

export const slideOf = (layout: Layout, more: Partial<Omit<Slide, 'id' | 'layout'>> = {}): Omit<Slide, 'id'> => ({ layout, title: '', subtitle: '', bullets: '', picture: null, transition: 'none', ...more });
export function deckOf(...slides: Omit<Slide, 'id'>[]): Deck {
  const list = (slides.length === 0 ? [slideOf('title')] : slides).map((s, i) => ({ ...s, id: i + 1 }));
  return { slides: list, current: 0, view: 'normal', show: null, ranToEnd: false, from: 0, nextId: list.length + 1 };
}

export const points = (s: Slide) => s.bullets.split('\n').map((b) => b.trim()).filter(Boolean);
const edited = (d: Deck, slides: readonly Slide[], current = d.current): Deck => ({ ...d, slides, current: Math.max(0, Math.min(current, slides.length - 1)), ranToEnd: false });
const editing = (d: Deck) => d.show === null;

export function select(d: Deck, at: number): Deck {
  return editing(d) && at >= 0 && at < d.slides.length ? { ...d, current: at } : d;
}
export function setView(d: Deck, view: Deck['view']): Deck {
  return editing(d) ? { ...d, view } : d;
}

// A new slide goes in after the one being worked on, and becomes that one.
export function addSlide(d: Deck, layout: Layout): Deck {
  if (!editing(d)) return d;
  const slide: Slide = { ...slideOf(layout), id: d.nextId };
  const at = d.current + 1;
  return { ...edited(d, [...d.slides.slice(0, at), slide, ...d.slides.slice(at)], at), nextId: d.nextId + 1 };
}

export function duplicate(d: Deck): Deck {
  const s = d.slides[d.current];
  if (!editing(d) || !s) return d;
  const at = d.current + 1;
  return { ...edited(d, [...d.slides.slice(0, at), { ...s, id: d.nextId }, ...d.slides.slice(at)], at), nextId: d.nextId + 1 };
}

export function deleteSlide(d: Deck): Deck | string {
  if (!editing(d)) return d;
  if (d.slides.length === 1) return 'A presentation keeps at least one slide.';
  return edited(d, d.slides.filter((_, i) => i !== d.current), Math.min(d.current, d.slides.length - 2));
}

// Move the slide being worked on one place earlier or later; it stays the one being worked on.
export function move(d: Deck, by: -1 | 1): Deck {
  const to = d.current + by;
  if (!editing(d) || to < 0 || to >= d.slides.length) return d;
  const slides = [...d.slides];
  [slides[d.current], slides[to]] = [slides[to] as Slide, slides[d.current] as Slide];
  return edited(d, slides, to);
}

export function change(d: Deck, patch: Partial<Pick<Slide, 'title' | 'subtitle' | 'bullets' | 'layout' | 'transition'>>): Deck {
  if (!editing(d)) return d;
  return edited(d, d.slides.map((s, i) => (i === d.current ? { ...s, ...patch } : s)));
}

// A picture goes into the layout's picture placeholder; a layout without one cannot take it.
export function insertPicture(d: Deck, picture: Picture | null): Deck | string {
  const s = d.slides[d.current];
  if (!editing(d) || !s) return d;
  if (picture !== null && !has(s.layout).picture) return `The ${layouts[s.layout].name} layout has no placeholder for a picture. Choose Two Content or Picture with Caption first.`;
  return edited(d, d.slides.map((x, i) => (i === d.current ? { ...x, picture } : x)));
}

export function transitionAll(d: Deck, transition: Transition): Deck {
  return editing(d) ? edited(d, d.slides.map((s) => ({ ...s, transition }))) : d;
}

// The slide show: from the first slide, or from the one being worked on.
export function startShow(d: Deck, from: 'start' | 'current'): Deck {
  const at = from === 'start' ? 0 : d.current;
  return { ...d, show: at, from: at };
}
// A click, the space bar, Enter or the right arrow: the next slide; after the last, the black screen; after that, out.
export function advance(d: Deck): Deck {
  if (d.show === null) return d;
  if (d.show >= d.slides.length) return { ...d, show: null };
  const next = d.show + 1;
  return { ...d, show: next, ranToEnd: d.ranToEnd || (next >= d.slides.length && d.from === 0) };
}
export function back(d: Deck): Deck {
  return d.show === null || d.show === 0 ? d : { ...d, show: d.show - 1 };
}
// Esc: the show stops where it is.
export function endShow(d: Deck): Deck {
  return d.show === null ? d : { ...d, show: null, current: Math.min(d.show, d.slides.length - 1) };
}

// ------------------------------------------------------------------ tasks

type C = Cond<Deck>;
const same = (a: string, b: string) => a.replace(/[‘’]/g, '\'').replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
const nth = (n: number) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][n - 1] ?? `${n}th`;
const at = (d: Deck, n: number) => d.slides[n - 1];
// What a slide shows of a field: text in a placeholder its layout does not have is not on the slide.
const shows = (s: Slide | undefined, k: 'title' | 'subtitle') => (s && has(s.layout)[k] ? s[k] : '');

export const count = (n: number): C => ({ says: `There are ${n} slides`, met: (d) => d.slides.length === n });
export const layoutIs = (n: number, l: Layout): C => ({ says: `Slide ${n} has the ${layouts[l].name} layout`, met: (d) => at(d, n)?.layout === l });
export const titleIs = (n: number, t: string): C => ({ says: `Slide ${n}'s title is: ${t}`, met: (d) => same(shows(at(d, n), 'title'), t) });
export const subtitleIs = (n: number, t: string): C => ({ says: `Slide ${n}'s subtitle is: ${t}`, met: (d) => same(shows(at(d, n), 'subtitle'), t) });
export const bulletsAre = (n: number, want: readonly string[]): C => ({
  says: `Slide ${n} has the points: ${want.join(' / ')}`,
  met: (d) => { const s = at(d, n); if (!s || !has(s.layout).bullets) return false; const p = points(s); return p.length === want.length && p.every((x, i) => same(x, want[i] as string)); },
});
export const pictureIs = (n: number, p: Picture): C => ({ says: `Slide ${n} shows the picture ${pictures[p]}`, met: (d) => { const s = at(d, n); return s !== undefined && has(s.layout).picture && s.picture === p; } });
export const order = (titles: readonly string[]): C => ({
  says: `The slides are in the order: ${titles.join(', ')}`, met: (d) => d.slides.length === titles.length && d.slides.every((s, i) => same(s.title, titles[i] as string)),
});
export const noSlide = (title: string): C => ({ says: `There is no slide titled ${title}`, met: (d) => !d.slides.some((s) => same(s.title, title)) });
export const allTransition = (t: Transition): C => ({ says: `Every slide has the ${transitions[t]} transition`, met: (d) => d.slides.every((s) => s.transition === t) });
export const transitionIs = (n: number, t: Transition): C => ({ says: `The ${nth(n)} slide has the ${transitions[t]} transition`, met: (d) => at(d, n)?.transition === t });
export const presented: C = { says: 'The slide show was run from the first slide to the end, after the last change', met: (d) => d.ranToEnd && d.show === null };

const school = () => deckOf(
  slideOf('title', { title: 'Our School', subtitle: 'Unity College, Ibadan' }),
  slideOf('content', { title: 'School rules', bullets: 'Be punctual\nWear the uniform\nRespect everyone' }),
);

export const guided: readonly LabTask<Deck>[] = [
  {
    id: 'title', title: 'The title slide',
    ask: 'This is the first slide of a presentation. Give it the title Our School and the subtitle Unity College, Ibadan.',
    start: () => deckOf(slideOf('title')),
    conditions: [titleIs(1, 'Our School'), subtitleIs(1, 'Unity College, Ibadan')],
    how: ['A slide has placeholders: boxes that say "Click to add title". Click in one and type.', 'The Title Slide layout has two: a title and a subtitle. It is used for the first slide.'],
  },
  {
    id: 'new', title: 'A new slide',
    ask: 'Add a second slide with the Title and Content layout. Its title is School rules, and its three points are: Be punctual, Wear the uniform, Respect everyone.',
    start: () => deckOf(slideOf('title', { title: 'Our School', subtitle: 'Unity College, Ibadan' })),
    conditions: [count(2), layoutIs(2, 'content'), titleIs(2, 'School rules'), bulletsAre(2, ['Be punctual', 'Wear the uniform', 'Respect everyone'])],
    how: ['Choose New slide and pick the layout. The new slide goes in after the one you are on.', 'Type the title. In the content placeholder, type each point on its own line: Enter starts the next point.', 'Keep points short. A slide is read at a glance; the speaker says the rest.'],
  },
  {
    id: 'picture', title: 'Layout and picture',
    ask: 'Change slide 2 to the Two Content layout and put the picture of the school building in it.',
    start: school,
    conditions: [layoutIs(2, 'two'), pictureIs(2, 'school'), bulletsAre(2, ['Be punctual', 'Wear the uniform', 'Respect everyone'])],
    how: ['Select slide 2 in the strip of slides.', 'Choose its layout from the Layout list. The text already typed stays.', 'Two Content has a second placeholder, for a picture. Choose Picture and pick the file.', 'A layout with no picture placeholder refuses a picture.'],
  },
  {
    id: 'sorter', title: 'The slide sorter',
    ask: 'In the slide sorter, put the slides in this order: Our School, History, Clubs, Thank you. Delete the slide titled Draft.',
    start: () => deckOf(slideOf('title', { title: 'Our School' }), slideOf('title-only', { title: 'Thank you' }), slideOf('content', { title: 'Clubs', bullets: 'Press club\nJETS club' }),
      slideOf('content', { title: 'Draft', bullets: 'ideas' }), slideOf('content', { title: 'History', bullets: 'Founded in 1962' })),
    conditions: [noSlide('Draft'), order(['Our School', 'History', 'Clubs', 'Thank you'])],
    how: ['Choose Slide sorter: every slide is shown small, in order, so the whole presentation can be seen at once.', 'Select a slide, then move it earlier or later. On a real program it can also be dragged.', 'Select the Draft slide and choose Delete.'],
  },
  {
    id: 'transition', title: 'Transitions',
    ask: 'Give the first slide the Push transition and every other slide the Fade transition.',
    start: () => deckOf(slideOf('title', { title: 'Our School' }), slideOf('content', { title: 'History', bullets: 'Founded in 1962' }), slideOf('title-only', { title: 'Thank you' })),
    conditions: [transitionIs(1, 'push'), transitionIs(2, 'fade'), transitionIs(3, 'fade')],
    how: ['A transition is the effect with which a slide comes on in the show.', 'Choose Fade and then Apply to all: every slide has it.', 'Then select slide 1 and choose Push for that slide alone.'],
  },
  {
    id: 'show', title: 'The slide show',
    ask: 'Run the slide show from the first slide all the way to the end.',
    start: () => deckOf(slideOf('title', { title: 'Our School', subtitle: 'Unity College, Ibadan', transition: 'fade' }), slideOf('content', { title: 'History', bullets: 'Founded in 1962\nNow 900 students', transition: 'push' }),
      slideOf('title-only', { title: 'Thank you', transition: 'wipe' })),
    conditions: [presented],
    how: ['Choose Slide show (F5 on a real program). The slide fills the screen.', 'Click, or press the space bar, Enter or the right arrow, for the next slide. The left arrow goes back.', 'After the last slide the screen goes black: "End of slide show". One more click leaves it. Esc leaves at any time.'],
  },
];

export const practice: readonly LabTask<Deck>[] = [
  {
    id: 'club', title: 'A club\'s presentation',
    ask: 'Build a three-slide presentation for the Press Club. Slide 1, Title Slide: "Press Club", subtitle "Join us". Slide 2, Title and Content: "What we do", with the points "Write the school magazine" and "Report on events". Slide 3, Picture with Caption: the picture of the books, with the title "Meetings: Fridays". Fade on every slide. Then run the show to the end.',
    start: () => deckOf(slideOf('title')),
    conditions: [count(3), titleIs(1, 'Press Club'), subtitleIs(1, 'Join us'), layoutIs(2, 'content'), titleIs(2, 'What we do'), bulletsAre(2, ['Write the school magazine', 'Report on events']),
      layoutIs(3, 'picture'), pictureIs(3, 'book'), titleIs(3, 'Meetings: Fridays'), allTransition('fade'), presented],
    how: ['Build the slides in order with New slide.', 'Fade, then Apply to all.', 'Run the show last: a change after it means it has not been run on the finished deck.'],
  },
];

export const mastery: readonly LabTask<Deck>[] = [
  {
    id: 'check-deck', title: 'A presentation from a brief',
    ask: 'Finish this presentation on keeping the computer room safe, so that it has exactly the five slides given, in this order. Delete the Draft slide. Give every slide the Fade transition. Then run the slide show from the first slide to the end.',
    given: [
      'Slide 1, Title Slide: title "The Computer Room"; subtitle "SS2 Data Processing"',
      'Slide 2, Title and Content: title "Rules"; points "No food or drink", "Shut down properly", "Report faults"',
      'Slide 3, Two Content: title "Power"; points "Use a UPS", "Do not overload sockets"; picture: Computer.jpg',
      'Slide 4, Picture with Caption: picture Bar chart.png; title "Faults reported this term"',
      'Slide 5, Title Only: title "Thank you"',
    ],
    start: () => deckOf(slideOf('title-only', { title: 'Thank you' }), slideOf('content', { title: 'Draft', bullets: 'things to say' }), slideOf('content', { title: 'Rules', bullets: 'No food or drink' })),
    conditions: [
      count(5), noSlide('Draft'),
      layoutIs(1, 'title'), titleIs(1, 'The Computer Room'), subtitleIs(1, 'SS2 Data Processing'),
      layoutIs(2, 'content'), titleIs(2, 'Rules'), bulletsAre(2, ['No food or drink', 'Shut down properly', 'Report faults']),
      layoutIs(3, 'two'), titleIs(3, 'Power'), bulletsAre(3, ['Use a UPS', 'Do not overload sockets']), pictureIs(3, 'computer'),
      layoutIs(4, 'picture'), pictureIs(4, 'chart'), titleIs(4, 'Faults reported this term'),
      layoutIs(5, 'title-only'), titleIs(5, 'Thank you'),
      allTransition('fade'), presented,
    ],
    how: [],
  },
];
