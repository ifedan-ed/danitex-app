// Copied from web/src/complabs/flowcharts/route.ts; keep the two in step.
// Where a flow line is drawn: the right-angled path from one symbol to the
// next, as flowcharts are drawn by hand with a ruler. No React; the web
// canvas and the app's canvas draw the same paths.
//
// A line leaves from the bottom of a symbol; a decision's from the point
// facing where it goes (the bottom for a step straight below, a side for a
// step across or a loop back), the way textbooks draw them. A line enters the top of a symbol below
// it. A line back up (a loop) goes out to the margin beside both symbols,
// up, and into the side of the symbol it returns to, so it never crosses
// the chart it loops round.

import { canvasWidth, sizeOf, type Chart, type Flow, type Sym } from './flow';

export interface Pt { x: number; y: number }

export interface Drawn {
  points: Pt[];
  // Where a decision's Yes or No is written, beside the line's start.
  label?: Pt & { text: string; anchor: 'start' | 'end' };
}

const gap = 18;

function box(s: Sym) {
  const { w, h } = sizeOf(s);
  return { left: s.x - w / 2, right: s.x + w / 2, top: s.y - h / 2, bottom: s.y + h / 2, w, h };
}

export function route(chart: Chart, line: Flow): Drawn | null {
  const a = chart.symbols.find((s) => s.id === line.from);
  const b = chart.symbols.find((s) => s.id === line.to);
  if (!a || !b) return null;
  const A = box(a);
  const B = box(b);
  // A decision's line leaves from the point facing where it goes: the
  // bottom for a step straight below, the side for a step across or for a
  // loop back up (so a loop's line and a line down never leave together).
  const side = a.kind !== 'decision' ? null
    : B.top < a.y ? (b.x > a.x + 4 ? 'right' : 'left')
      : Math.abs(b.x - a.x) < A.w / 4 ? null
        : b.x < a.x ? 'left' : 'right';
  const start: Pt = side === 'left' ? { x: A.left, y: a.y } : side === 'right' ? { x: A.right, y: a.y } : { x: a.x, y: A.bottom };
  const label = line.branch
    ? side
      ? { x: start.x + (side === 'right' ? 6 : -6), y: start.y + (side === 'right' ? -7 : 14), text: line.branch, anchor: side === 'right' ? 'start' as const : 'end' as const }
      : { x: start.x + 7, y: start.y + 13, text: line.branch, anchor: 'start' as const }
    : undefined;

  let points: Pt[];
  if (B.top >= start.y + gap) {
    // Downward: into the top of the symbol below.
    const end = { x: b.x, y: B.top };
    if (side) {
      // Out of the side; if the symbol below sits under the decision, step
      // clear of the diamond before going down.
      const clear = Math.abs(b.x - a.x) < (A.w + B.w) / 4;
      const sx = clear ? (side === 'right' ? Math.min(canvasWidth - 6, A.right + gap) : Math.max(6, A.left - gap)) : b.x;
      points = clear
        ? [start, { x: sx, y: start.y }, { x: sx, y: B.top - gap }, { x: b.x, y: B.top - gap }, end]
        : [start, { x: b.x, y: start.y }, end];
    } else if (Math.abs(b.x - start.x) < 1) {
      points = [start, end];
    } else {
      const mid = Math.round((start.y + B.top) / 2);
      points = [start, { x: start.x, y: mid }, { x: b.x, y: mid }, end];
    }
  } else if (side === 'right' && Math.abs(b.y - a.y) < 4 && B.left > start.x) {
    // Level and to the right: straight across into its left side.
    points = [start, { x: B.left, y: b.y }];
  } else if (side === 'right' || (side === null && b.x > a.x + (A.w + B.w) / 2)) {
    // Up (or level) on the right: round the right of both, into B's right side.
    const gx = Math.min(canvasWidth - 6, Math.max(A.right, B.right) + gap);
    const out = side ? [start] : [start, { x: start.x, y: start.y + gap / 2 }];
    points = [...out, { x: gx, y: out[out.length - 1]!.y }, { x: gx, y: b.y }, { x: B.right, y: b.y }];
  } else {
    // Up (a loop) on the left: round the left of both, into B's left side.
    const gx = Math.max(6, Math.min(A.left, B.left) - gap);
    const out = side ? [start] : [start, { x: start.x, y: start.y + gap / 2 }];
    points = [...out, { x: gx, y: out[out.length - 1]!.y }, { x: gx, y: b.y }, { x: B.left, y: b.y }];
  }
  return { points, label };
}

export const pathOf = (pts: readonly Pt[]) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');

// The symbol under a point on the canvas, if any (the topmost drawn).
export function symbolAt(chart: Chart, p: Pt): Sym | undefined {
  for (let i = chart.symbols.length - 1; i >= 0; i--) {
    const s = chart.symbols[i]!;
    const B = box(s);
    if (p.x >= B.left && p.x <= B.right && p.y >= B.top && p.y <= B.bottom) return s;
  }
  return undefined;
}

// The outline of each kind of symbol, centred on (0, 0): the shapes the
// papers print (terminator a rounded box, input/output a parallelogram,
// decision a diamond, connector a circle; the predefined process, shown in
// the key only, a rectangle with doubled sides).
export function outline(kind: Sym['kind'] | 'predefined', w: number, h: number): string {
  const x = w / 2;
  const y = h / 2;
  switch (kind) {
    case 'terminal': {
      const r = y;
      return `M${-x + r} ${-y} H${x - r} A${r} ${r} 0 0 1 ${x - r} ${y} H${-x + r} A${r} ${r} 0 0 1 ${-x + r} ${-y} Z`;
    }
    case 'io': {
      const s = Math.min(14, w / 6);
      return `M${-x + s} ${-y} H${x} L${x - s} ${y} H${-x} Z`;
    }
    case 'decision': return `M0 ${-y} L${x} 0 L0 ${y} L${-x} 0 Z`;
    case 'connector': return `M${-x} 0 A${x} ${x} 0 1 1 ${x} 0 A${x} ${x} 0 1 1 ${-x} 0 Z`;
    case 'predefined': return `M${-x} ${-y} H${x} V${y} H${-x} Z M${-x + 10} ${-y} V${y} M${x - 10} ${-y} V${y}`;
    default: return `M${-x} ${-y} H${x} V${y} H${-x} Z`;
  }
}

// The size of the words in a symbol: as large as fits its width, from
// 9.5 to 13 units, so a long statement shrinks rather than spills.
export function fontFor(s: Pick<Sym, 'kind' | 'text'>): number {
  const { w } = sizeOf(s);
  const room = s.kind === 'decision' ? w * 0.62 : s.kind === 'io' ? w - 34 : s.kind === 'connector' ? w - 8 : w - 14;
  const longest = Math.max(1, ...s.text.split('\n').map((l) => l.trim().length));
  return Math.max(9.5, Math.min(13, room / (0.58 * longest)));
}
