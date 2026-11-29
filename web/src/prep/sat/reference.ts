// The SAT reference sheet's content, pure, so the website's dialog
// (ReferenceSheet.tsx) and the phone app's sheet show the same formulas.

// The formulas a Math candidate may look at throughout, as on the day: the
// facts the College Board's sheet gives, written out by danitex.
export const referenceRows: { name: string; formula: string }[] = [
  { name: 'Circle', formula: '$A = \\pi r^2 \\qquad C = 2\\pi r$' },
  { name: 'Rectangle', formula: '$A = \\ell w$' },
  { name: 'Triangle', formula: '$A = \\tfrac{1}{2} b h$' },
  { name: 'Right triangle', formula: '$c^2 = a^2 + b^2$' },
  { name: 'Special right triangles: 30°, 60°, 90°', formula: 'sides $x$, $x\\sqrt{3}$ and $2x$' },
  { name: 'Special right triangles: 45°, 45°, 90°', formula: 'sides $s$, $s$ and $s\\sqrt{2}$' },
  { name: 'Rectangular box', formula: '$V = \\ell w h$' },
  { name: 'Cylinder', formula: '$V = \\pi r^2 h$' },
  { name: 'Sphere', formula: '$V = \\tfrac{4}{3}\\pi r^3$' },
  { name: 'Cone', formula: '$V = \\tfrac{1}{3}\\pi r^2 h$' },
  { name: 'Pyramid', formula: '$V = \\tfrac{1}{3}\\ell w h$' },
];

export const referenceFacts = [
  'The number of degrees of arc in a circle is 360.',
  'The number of radians of arc in a circle is $2\\pi$.',
  'The sum of the measures in degrees of the angles of a triangle is 180.',
];
