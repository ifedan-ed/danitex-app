// Ported from web/src/complabs/slides/slides.test.ts (the same cases against the app's copy of the logic).
import { checkTask, type LabTask } from '@/features/labs/computer/task';
import {
  addSlide, advance, back, change, deckOf, deleteSlide, duplicate, endShow, guided, has, insertPicture, mastery, move, points, practice, select, setView, slideOf, startShow, transitionAll,
  type Deck, type Layout,
} from '@/features/labs/computer/slides/deck';

const ok = (r: Deck | string): Deck => { if (typeof r === 'string') throw new Error(r); return r; };
const run = (d: Deck, ...steps: ((x: Deck) => Deck)[]) => steps.reduce((x, f) => f(x), d);
const titles = (d: Deck) => d.slides.map((s) => s.title);
// Run the show from the first slide through to the end and out.
const present = (d: Deck) => { let x = startShow(d, 'start'); while (x.show !== null) x = advance(x); return x; };
// Add a slide after the last one.
const add = (layout: Layout, patch: Parameters<typeof change>[1] = {}) => (d: Deck) => change(addSlide(select(d, d.slides.length - 1), layout), patch);

describe('the deck', () => {
  const three = deckOf(slideOf('title', { title: 'A' }), slideOf('content', { title: 'B' }), slideOf('content', { title: 'C' }));

  it('puts a new slide after the one being worked on, and goes to it', () => {
    const d = addSlide(three, 'two');
    expect(titles(d)).toEqual(['A', '', 'B', 'C']);
    expect(d.current).toBe(1);
    expect(d.slides[1]).toMatchObject({ layout: 'two', id: 4 });
    expect(new Set(duplicate(d).slides.map((s) => s.id)).size).toBe(5);
    expect(titles(duplicate(select(three, 2)))).toEqual(['A', 'B', 'C', 'C']);
  });

  it('moves a slide one place and stops at the ends', () => {
    expect(titles(move(select(three, 2), -1))).toEqual(['A', 'C', 'B']);
    expect(move(select(three, 2), -1).current).toBe(1);
    expect(move(select(three, 2), 1)).toEqual(select(three, 2));
    expect(move(three, -1)).toEqual(three);
  });

  it('deletes the slide being worked on, but never the last one left', () => {
    expect(titles(ok(deleteSlide(select(three, 1))))).toEqual(['A', 'C']);
    expect(ok(deleteSlide(select(three, 2))).current).toBe(1);
    expect(deleteSlide(deckOf())).toMatch(/at least one slide/);
  });

  it('keeps a slide’s text when its layout changes', () => {
    const d = change(change(select(three, 1), { bullets: 'one\n\n two \n' }), { layout: 'two' });
    expect(points(d.slides[1]!)).toEqual(['one', 'two']);
    expect(change(d, { layout: 'title-only' }).slides[1]!.bullets).toBe('one\n\n two \n');
  });

  it('takes a picture only where the layout has a placeholder for one', () => {
    expect(insertPicture(three, 'school')).toMatch(/Title Slide layout has no placeholder for a picture/);
    expect(insertPicture(select(three, 1), 'school')).toMatch(/Title and Content layout has no placeholder/);
    const d = ok(insertPicture(change(select(three, 1), { layout: 'picture' }), 'school'));
    expect(d.slides[1]!.picture).toBe('school');
    expect(ok(insertPicture(d, null)).slides[1]!.picture).toBeNull();
    expect((['title', 'content', 'two', 'picture', 'title-only', 'blank'] as const).filter((l) => has(l).picture)).toEqual(['two', 'picture']);
    expect(has('blank')).toEqual({ title: false, subtitle: false, bullets: false, picture: false });
  });

  it('sets a transition on one slide or on all', () => {
    expect(change(three, { transition: 'push' }).slides.map((s) => s.transition)).toEqual(['push', 'none', 'none']);
    expect(transitionAll(three, 'fade').slides.every((s) => s.transition === 'fade')).toBe(true);
  });

  it('runs the show slide by slide, to a black screen, and out', () => {
    let d = startShow(select(three, 2), 'start');
    expect(d.show).toBe(0);
    d = advance(advance(d));
    expect(d.show).toBe(2);
    expect(back(d).show).toBe(1);
    expect(back(startShow(three, 'start')).show).toBe(0);
    d = advance(d);
    expect(d.show).toBe(3);
    expect(d.ranToEnd).toBe(true);
    d = advance(d);
    expect(d.show).toBeNull();
    expect(d.ranToEnd).toBe(true);
    // Nothing is edited while the show runs.
    const running = startShow(three, 'start');
    expect(addSlide(running, 'blank')).toBe(running);
    expect(change(running, { title: 'x' })).toBe(running);
    expect(setView(running, 'sorter')).toBe(running);
  });

  it('does not count a show left early, one begun part-way, or one run before a change', () => {
    const left = endShow(advance(startShow(three, 'start')));
    expect(left).toMatchObject({ show: null, ranToEnd: false, current: 1 });
    let part = startShow(select(three, 1), 'current');
    while (part.show !== null) part = advance(part);
    expect(part.ranToEnd).toBe(false);
    expect(change(present(three), { title: 'New' }).ranToEnd).toBe(false);
    expect(select(present(three), 1).ranToEnd).toBe(true);
  });
});

describe('the presentation tasks', () => {
  const solutions: Record<string, (d: Deck) => Deck> = {
    title: (d) => change(d, { title: 'Our School', subtitle: 'Unity College, Ibadan' }),
    new: (d) => change(addSlide(d, 'content'), { title: 'School rules', bullets: 'Be punctual\nWear the uniform\nRespect everyone' }),
    picture: (d) => ok(insertPicture(change(select(d, 1), { layout: 'two' }), 'school')),
    sorter: (d) => run(d, (x) => ok(deleteSlide(select(x, 3))), (x) => move(select(x, 3), -1), (x) => move(x, -1), (x) => move(select(x, 3), -1)),
    transition: (d) => change(select(transitionAll(d, 'fade'), 0), { transition: 'push' }),
    show: present,
    club: (d) => run(d, (x) => change(x, { title: 'Press Club', subtitle: 'Join us' }), add('content', { title: 'What we do', bullets: 'Write the school magazine\nReport on events' }),
      add('picture', { title: 'Meetings: Fridays' }), (x) => ok(insertPicture(x, 'book')), (x) => transitionAll(x, 'fade'), present),
    'check-deck': (d) => run(d, (x) => ok(deleteSlide(select(x, 1))), (x) => move(select(x, 0), 1),
      (x) => change(select(x, 0), { bullets: 'No food or drink\nShut down properly\nReport faults' }),
      (x) => change(addSlide(select(x, 0), 'two'), { title: 'Power', bullets: 'Use a UPS\nDo not overload sockets' }), (x) => ok(insertPicture(x, 'computer')),
      (x) => ok(insertPicture(change(addSlide(x, 'picture'), { title: 'faults reported this term ' }), 'chart')),
      (x) => change(move(addSlide(select(x, 0), 'title'), -1), { title: 'The Computer Room', subtitle: 'SS2 Data Processing' }),
      (x) => transitionAll(x, 'fade'), present),
  };
  const all: LabTask<Deck>[] = [...guided, ...practice, ...mastery];
  const solve = (t: LabTask<Deck>) => (solutions[t.id] as (d: Deck) => Deck)(t.start());
  const task = (id: string) => all.find((t) => t.id === id)!;
  const unmet = (id: string, d: Deck) => checkTask(task(id), d).conditions.filter((c) => !c.met).map((c) => c.says);

  it.each(all.map((t) => [t.id, t] as const))('%s: not done at the start, done by its solution', (_, t) => {
    expect(checkTask(t, t.start()).done).toBe(false);
    expect(unmet(t.id, solve(t))).toEqual([]);
    expect(new Set(t.conditions.map((c) => c.says)).size).toBe(t.conditions.length);
  });

  it('does not count text in a placeholder the layout does not show', () => {
    const d = change(change(task('new').start(), { title: 'x' }), {});
    const hidden = change(addSlide(d, 'blank'), { title: 'School rules', bullets: 'Be punctual\nWear the uniform\nRespect everyone' });
    expect(unmet('new', hidden)).toEqual(['Slide 2 has the Title and Content layout', 'Slide 2\'s title is: School rules', 'Slide 2 has the points: Be punctual / Wear the uniform / Respect everyone']);
  });

  it('wants the show run on the finished deck, to the end', () => {
    const done = solve(task('check-deck'));
    expect(unmet('check-deck', change(done, { transition: 'fade' }))).toEqual(['The slide show was run from the first slide to the end, after the last change']);
    expect(unmet('check-deck', advance(startShow(done, 'start')))).toHaveLength(1);
    expect(unmet('show', endShow(advance(startShow(task('show').start(), 'start'))))).toHaveLength(1);
  });

  it('wants the points in order and no more', () => {
    const t = task('new');
    const d = change(addSlide(t.start(), 'content'), { title: 'School rules', bullets: 'Wear the uniform\nBe punctual\nRespect everyone' });
    expect(unmet('new', d)).toHaveLength(1);
    expect(unmet('new', change(d, { bullets: 'Be punctual\nWear the uniform\nRespect everyone\nSmile' }))).toHaveLength(1);
  });
});
