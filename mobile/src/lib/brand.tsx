// The app's main colour: danitex green in Prep; in the School app, the
// school's own colour once a school is chosen (its primary_colour from the
// finder), as the school's website shows it. Every button, tab and chip
// reads it from here, so a school's colour gives a whole, consistent set,
// in light and in dark (brandFrom in lib/theme.ts). Text on the colour is
// white or near-black by its brightness, so a school that chose a pale
// yellow still has readable buttons.
import { createContext, useContext, useMemo, type ReactNode } from "react";

import { brandFrom, useScheme, type Brand } from "./theme";

export { brandFrom, luminance, type Brand } from "./theme";

const Ctx = createContext<Brand>(brandFrom(null));

/** Sits inside SchemeProvider: the set is made for the scheme on screen. */
export function BrandProvider({ colour, children }: { colour?: string | null; children: ReactNode }) {
  const scheme = useScheme();
  const brand = useMemo(() => brandFrom(colour, scheme), [colour, scheme]);
  return <Ctx.Provider value={brand}>{children}</Ctx.Provider>;
}

export function useBrand(): Brand {
  return useContext(Ctx);
}
