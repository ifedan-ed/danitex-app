// Angles in degrees or radians, for every calculator here: the scientific
// keys (scientific.ts, Deg by default, as a Casio fx starts) and the graph
// (expr.ts through graph.ts, Rad by default, as Desmos and the SAT's
// Desmos start). One file so a sine in degrees is worked the same way, and
// as exactly, wherever it is typed. Pure and with no imports, like the rest
// of this folder, so the phone apps run it too.

export type Angle = 'deg' | 'rad';

export type TrigName = 'sin' | 'cos' | 'tan';

// sin, cos or tan of x in the unit given. In degrees it is exact at a
// whole number of right angles: sin 180° is 0 and tan 90° has no value
// (NaN, so a graph breaks there rather than joining +∞ to −∞), where
// floating point would say 1.2e-16 and 1.6e16.
export function trigIn(fn: TrigName, x: number, angle: Angle): number {
  if (angle === 'deg') {
    const r = ((x % 360) + 360) % 360;
    if (r % 90 === 0) {
      const q = r / 90; // 0, 1, 2 or 3 right angles
      if (fn === 'sin') return [0, 1, 0, -1][q]!;
      if (fn === 'cos') return [1, 0, -1, 0][q]!;
      return q % 2 === 0 ? 0 : NaN;
    }
    x = (x * Math.PI) / 180;
  }
  return fn === 'sin' ? Math.sin(x) : fn === 'cos' ? Math.cos(x) : Math.tan(x);
}

// The inverse: an angle in the unit given (sin⁻¹ 0.5 is 30 in degrees).
export function inverseTrigIn(fn: TrigName, v: number, angle: Angle): number {
  const r = fn === 'sin' ? Math.asin(v) : fn === 'cos' ? Math.acos(v) : Math.atan(v);
  return angle === 'deg' ? (r * 180) / Math.PI : r;
}
