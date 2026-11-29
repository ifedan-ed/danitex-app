// Dark mode follows the phone: the palettes, a school's colour in each
// scheme, and the hooks switching when the scheme does.
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { BrandProvider, useBrand } from "@/lib/brand";
import { brandFrom, contrast, makeStyles, palettes, SchemeProvider, useColors } from "@/lib/theme";

const SCHOOLS = ["#1f6b4f", "#1d4ed8", "#fde047", "#7c2d12", "#000000", "#ffffff", "#be185d", "#0891b2"];

test("every school's colour reads on the card, and its text reads on it, in both schemes", () => {
  for (const scheme of ["light", "dark"] as const) {
    for (const c of SCHOOLS) {
      const b = brandFrom(c, scheme);
      expect(contrast(b.primary, b.onPrimary)).toBeGreaterThanOrEqual(4.5);
      if (scheme === "dark") expect(contrast(b.primary, palettes.dark.card)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test("light keeps the colour as the school chose it", () => {
  expect(brandFrom("#1d4ed8", "light").primary).toBe("#1d4ed8");
  expect(brandFrom("blue", "light").primary).toBe("#1f6b4f");
});

test("text and its grounds read in dark", () => {
  const d = palettes.dark;
  expect(contrast(d.text, d.bg)).toBeGreaterThanOrEqual(7);
  expect(contrast(d.muted, d.card)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(d.subtle, d.well)).toBeGreaterThanOrEqual(4.5);
  for (const k of ["ok", "danger", "warn", "info"] as const) expect(contrast(d[`${k}Fg`], d[`${k}Bg`])).toBeGreaterThanOrEqual(4.5);
  // Pictures stay on white with dark ink in both.
  expect(d.paper).toBe("#ffffff");
  expect(contrast(d.paperInk, d.paper)).toBeGreaterThanOrEqual(7);
});

const useSt = makeStyles((c) => ({ box: { backgroundColor: c.card } }));

function Probe() {
  const c = useColors();
  const st = useSt();
  const b = useBrand();
  return <Text testID="p" style={st.box}>{`${c.text}|${b.primary}`}</Text>;
}

test("the hooks follow the scheme passed down, and switch with it", async () => {
  const tree = (scheme: "light" | "dark") => (
    <SchemeProvider scheme={scheme}><BrandProvider colour="#1d4ed8"><Probe /></BrandProvider></SchemeProvider>
  );
  const r = await render(tree("light"));
  expect(screen.getByTestId("p")).toHaveTextContent(`${palettes.light.text}|#1d4ed8`);
  expect(screen.getByTestId("p")).toHaveStyle({ backgroundColor: palettes.light.card });
  await r.rerender(tree("dark"));
  expect(screen.getByTestId("p")).toHaveTextContent(`${palettes.dark.text}|${brandFrom("#1d4ed8", "dark").primary}`);
  expect(screen.getByTestId("p")).toHaveStyle({ backgroundColor: palettes.dark.card });
});
