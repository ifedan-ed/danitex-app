/// <reference types="node" />
// Ported from web/src/labs/guide.test.ts (vitest to jest); the bench's
// logic is the website's own, copied into features/labs/bench.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { benchEvents, benchParts, pieces, stepAfter, timesFor, type GuideStep, type GuideTerm, type LabGuide } from '@/features/labs/bench/guide';

const steps: GuideStep[] = [
  { text: 'Set the length.', where: 'bench', done: 'length' },
  { text: 'Release the bob.', where: 'bench', done: 'release' },
  { text: 'Start the stopwatch.', where: 'bench', done: 'started' },
  { text: 'Stop it on the twentieth.', where: 'bench', done: 'timed' },
  { text: 'Record the time.', where: 'bench', done: 'record' },
  { text: 'Repeat for the other lengths.', where: 'bench', done: 'complete' },
  { text: 'Work out T.', where: 'table' },
];

// The step she is on after the event, from a place with nothing yet counted.
const after = (at: number, event: string) => stepAfter(steps, { at, got: 0 }, event).at;

describe('stepAfter', () => {
  it('moves past the step the event completes', () => {
    expect(after(1, 'release')).toBe(2);
  });
  it('catches up with a learner who is one step ahead of the guide', () => {
    expect(after(0, 'release')).toBe(2);
  });
  it('looks no further ahead than the next step', () => {
    expect(after(0, 'started')).toBe(0);
    expect(after(2, 'record')).toBe(2);
  });
  it('never passes over a reading that is still to be recorded', () => {
    expect(after(4, 'complete')).toBe(4);
    expect(after(4, 'record')).toBe(5);
  });
  it('stays put while she repeats: a second reading completes nothing ahead', () => {
    expect(after(5, 'release')).toBe(5);
    expect(after(5, 'record')).toBe(5);
    expect(after(5, 'complete')).toBe(6);
  });
  it('leaves a step ticked by hand alone, and the end of the guide', () => {
    expect(after(6, 'record')).toBe(6);
    expect(after(7, 'record')).toBe(7);
  });
});

// A step of several of the same action ("name C, A and B": three labels)
// waits for the last of them (the phone walkthrough of 2026-11-22 moved on
// after the first).
describe('stepAfter, a step that needs its event more than once', () => {
  const sheet: GuideStep[] = [
    { text: 'Tap where the arcs cross.', where: 'bench', done: 'crossing' },
    { text: 'Name C, A and B.', where: 'bench', done: 'label', times: 3 },
    { text: 'Join A to C.', where: 'bench', done: 'line' },
  ];
  it('counts each event and moves on only with the last', () => {
    let place = { at: 1, got: 0 };
    for (const want of [{ at: 1, got: 1 }, { at: 1, got: 2 }, { at: 2, got: 0 }]) {
      place = stepAfter(sheet, place, 'label');
      expect(place).toEqual(want);
    }
  });
  it('is not hurried by other events, and catching up counts the event as its first', () => {
    expect(stepAfter(sheet, { at: 1, got: 1 }, 'crossing')).toEqual({ at: 1, got: 1 });
    expect(stepAfter(sheet, { at: 0, got: 0 }, 'label')).toEqual({ at: 1, got: 1 });
    expect(timesFor(sheet[2])).toBe(1);
  });
});

describe('pieces', () => {
  const terms: GuideTerm[] = [{ term: 'titration', means: 'a' }, { term: 'rough titration', means: 'b' }, { term: 'period', means: 'c' }];
  it('cuts the text at a term, its plural and its capital', () => {
    expect(pieces('Two titrations. Period.', terms)).toEqual([
      { text: 'Two ' }, { term: terms[0], shown: 'titrations' }, { text: '. ' }, { term: terms[2], shown: 'Period' }, { text: '.' }]);
  });
  it('takes the longest term first', () => {
    expect(pieces('the rough titration', terms)[1]).toEqual({ term: terms[1], shown: 'rough titration' });
  });
  it('never cuts inside maths or inside a longer word', () => {
    expect(pieces('the $\\text{period}$ is periodic', terms)).toEqual([{ text: 'the $\\text{period}$ is periodic' }]);
  });
  it('leaves text with no terms whole', () => {
    expect(pieces('Close the key.', [])).toEqual([{ text: 'Close the key.' }]);
  });
});

// The labs as the bank holds them (internal/qbank/testdata/lab_*.json, the
// files the Go rules are tested on): every guide speaks only of events its
// bench here says and parts it here has, so the bank's lists and these
// cannot drift apart unseen.
describe('the guides in the bank', () => {
  const dir = resolve(__dirname, '..', '..', '..', 'internal', 'qbank', 'testdata');
  const labs = readdirSync(dir).filter((f) => /^lab_.*\.json$/.test(f)).map((f) => {
    const lab = (JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as { practical: { lab: { kind: string; guide?: LabGuide } } }).practical.lab;
    return { file: f, kind: lab.kind, guide: lab.guide };
  });

  it('has a guide for every science lab', () => {
    const guided = labs.filter((l) => l.guide);
    // Every lab but the graph paper sheets (the quadratic, a line, sine and
    // cosine, a quadratic and a line): eighteen to paper chromatography,
    // then the physics benches' practicals (internal/qbank/testdata/gen_physlabs.py).
    expect(guided).toHaveLength(labs.length - 4);
    expect(labs.filter((l) => !l.guide).map((l) => l.kind)).toEqual(['graph_paper', 'graph_paper', 'graph_paper', 'graph_paper']);
    expect(new Set(guided.map((l) => l.kind))).toEqual(new Set(Object.keys(benchEvents)));
  });

  it.each(labs.filter((l) => l.guide).map((l) => [l.file, l] as const))('%s names only what its bench says and has', (_file, lab) => {
    const events = benchEvents[lab.kind] ?? [];
    const parts = benchParts[lab.kind] ?? [];
    const guide = lab.guide as LabGuide;
    for (const s of guide.steps ?? []) {
      if (s.done) expect(events).toContain(s.done);
      if (s.focus) expect(parts).toContain(s.focus);
    }
    for (const n of guide.notes ?? []) expect(events).toContain(n.on);
  });

  it.each(labs.filter((l) => l.guide).map((l) => [l.file, l] as const))('%s can be walked from its first step to its last by its own events', (_file, lab) => {
    // Every bench step with an event is reached and passed when the events
    // come in the order the steps ask for them.
    const all = (lab.guide as LabGuide).steps ?? [];
    // A step that needs its event several times is given it that often.
    let place = { at: 0, got: 0 };
    for (const s of all) {
      if (!s.done) { place = { at: place.at + 1, got: 0 }; continue; }
      for (let k = 0; k < timesFor(s); k++) place = stepAfter(all, place, s.done);
    }
    expect(place).toEqual({ at: all.length, got: 0 });
  });
});
