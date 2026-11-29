// The website's tests of the shared anchoring (web/src/library/anchors.test.ts),
// ported beside the copy; keep the two in step.
import { anchorOf, byPlace, lay, placeOf, quoteOf, sentenceAround, validAnchor, wordsOf, type Anchor } from '@/features/learn/anchors';

// A highlight is four numbers into the chapter's own words. Two screens
// that draw the chapter differently have to mean the same words by them,
// so the finding is tested on its own, against drawings that differ.

const blocks = [
  'Where it came from',
  'Nobody invented the mole. It was built, piece by piece, by chemists who needed to count.',
  'the mass in grams',
  'the molar mass',
  'The mole is a number. The mole is a number.',
];
// The browser: blocks run together, the maths gone, a code block's text in
// the middle that the chapter's running text does not have.
const browser = 'Where it came from\nNobody invented the mole. It was built, piece by piece, by chemists who needed  to count.\n'
  + 'print(6.02e23)\nthe mass in grams\nthe molar mass\nThe mole is a number. The mole is a number.\n';
// The app: list markers drawn as text, other spacing, no code.
const app = 'Where it came from\n\nNobody invented the mole. It was built, piece by piece, by chemists who needed to count.\n\n'
  + '• the mass in grams\n• the molar mass\n\nThe mole is a number. The mole is a number.';

const at = (start_block: number, start_word: number, end_block: number, end_word: number): Anchor =>
  ({ start_block, start_word, end_block, end_word });
const over = (drawn: string, a: Anchor) => {
  const p = placeOf(lay(drawn, blocks), a);
  return p ? drawn.slice(p.start, p.end) : null;
};

describe('the words of a text', () => {
  it('are runs of letters, digits and marks, in lower case', () => {
    expect(wordsOf("Don't stop: 12 g.").map((w) => w.w)).toEqual(['don', 't', 'stop', '12', 'g']);
    // A tone mark typed as its own character stays in its word.
    expect(wordsOf('Òkó ni').map((w) => w.w)).toEqual(['òkó', 'ni']);
  });
});

describe('an anchor on two screens', () => {
  it('is over the same words however the chapter is drawn', () => {
    for (const drawn of [browser, app]) {
      expect(over(drawn, at(1, 0, 1, 4))).toBe('Nobody invented the mole');
      expect(over(drawn, at(2, 1, 2, 4))).toBe('mass in grams');
      expect(over(drawn, at(0, 0, 0, 4))).toBe('Where it came from');
    }
  });

  it('tells apart words that come twice by where they come', () => {
    for (const drawn of [browser, app]) {
      const second = placeOf(lay(drawn, blocks), at(4, 5, 4, 10))!;
      expect(drawn.slice(second.start, second.end)).toBe('The mole is a number');
      expect(second.start).toBe(drawn.lastIndexOf('The mole is a number'));
    }
  });

  it('runs across blocks', () => {
    expect(over(app, at(2, 2, 3, 2))).toBe('in grams\n• the molar');
  });

  it('paints from the first word found to the last when a screen leaves some out', () => {
    const cut = 'Nobody invented the mole. It was built by chemists who needed to count.';
    expect(over(cut, at(1, 4, 1, 12))).toBe('It was built by chemists');
    // The words left out are simply not painted: nothing else is.
    expect(over(cut, at(1, 7, 1, 8))).toBeNull();
  });

  it('is not placed when it is not of this chapter', () => {
    const l = lay(browser, blocks);
    expect(placeOf(l, at(9, 0, 9, 1))).toBeNull();
    expect(placeOf(l, at(1, 3, 1, 3))).toBeNull();
    expect(placeOf(l, at(1, 0, 1, 99))).toBeNull();
    expect(placeOf(l, at(2, 0, 1, 1))).toBeNull();
    expect(validAnchor(l.words, at(1, 0, 1, 4))).toBe(true);
  });

  it('does not take a short block from far away', () => {
    // "Summary" is not drawn here; the word turns up 60 words later in the
    // text. Taking it would carry every block between with it.
    const filler = Array.from({ length: 60 }, (_, i) => `w${i}`).join(' ');
    const l = lay(`${filler} summary of it all`, ['Summary', 'w0 w1 w2 w3']);
    expect(l.words[0]).toEqual([null]);
    expect(l.words[1]!.every(Boolean)).toBe(true);
  });
});

describe('a selection becomes an anchor', () => {
  it('snaps to the whole words it touches, and quotes the chapter', () => {
    const l = lay(browser, blocks);
    const from = browser.indexOf('vented');
    expect(anchorOf(l, from, browser.indexOf('mole.') + 2)).toEqual({
      anchor: at(1, 1, 1, 4), quote: 'invented the mole',
    });
  });

  it('gives the same anchor from either screen', () => {
    for (const drawn of [browser, app]) {
      const from = drawn.indexOf('mass in grams');
      const to = drawn.indexOf('molar') + 'molar'.length;
      expect(anchorOf(lay(drawn, blocks), from, to)).toEqual({ anchor: at(2, 1, 3, 2), quote: 'mass in grams\nthe molar' });
    }
  });

  it('is nothing over spaces, code or an empty stretch', () => {
    const l = lay(browser, blocks);
    expect(anchorOf(l, 18, 19)).toBeNull();
    const code = browser.indexOf('print');
    expect(anchorOf(l, code, code + 14)).toBeNull();
    expect(anchorOf(l, 5, 5)).toBeNull();
  });

  it('round-trips: the anchor of a place is the place of the anchor', () => {
    const l = lay(app, blocks);
    const a = at(1, 4, 1, 10);
    const p = placeOf(l, a)!;
    expect(anchorOf(l, p.start, p.end)!.anchor).toEqual(a);
  });
});

describe('quoteOf', () => {
  it('keeps the punctuation between the words and none around them', () => {
    expect(quoteOf(blocks, at(1, 4, 1, 10))).toBe('It was built, piece by piece');
    expect(quoteOf(blocks, at(9, 0, 9, 1))).toBe('');
  });
});

describe('byPlace', () => {
  it('puts anchors in reading order', () => {
    const list = [at(2, 0, 2, 1), at(1, 5, 1, 6), at(1, 0, 1, 2)];
    expect(list.sort(byPlace)).toEqual([at(1, 0, 1, 2), at(1, 5, 1, 6), at(2, 0, 2, 1)]);
  });
});

describe('the sentence around a word', () => {
  const text = 'Dr. Ade weighed 3.5 g of salt. "Is that all?" he asked. Yes.\nNext block here.';
  const around = (word: string) => {
    const p = sentenceAround(text, text.indexOf(word) + 1);
    return text.slice(p.start, p.end);
  };
  it('ends at a full stop that ends a sentence, not at a decimal point or a title', () => {
    expect(around('weighed')).toBe('Dr. Ade weighed 3.5 g of salt.');
    expect(around('salt')).toBe('Dr. Ade weighed 3.5 g of salt.');
  });
  it('does not end where the next word starts small', () => {
    expect(around('that')).toBe('"Is that all?" he asked.');
    expect(around('asked')).toBe('"Is that all?" he asked.');
  });
  it('stays inside its block', () => {
    expect(around('Yes')).toBe('Yes.');
    expect(around('block')).toBe('Next block here.');
  });
});
