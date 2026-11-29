// danitex's mark (brand/logo.svg: a lowercase "d" with a gold tick in its
// bowl, on its rounded green square), drawn from the same shapes so it is
// sharp at any size and needs no picture file. The mark is the brand's
// own artwork, the same in light and dark (white and gold on its green
// square read on either page), so its colours are literals here.
import { SvgXml } from "react-native-svg";

const MARK = (bg: string) =>
  `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${bg}"/><circle cx="28" cy="37" r="11.5" fill="none" stroke="#fff" stroke-width="6"/><rect x="36.5" y="11" width="6.5" height="38" rx="3.25" fill="#fff"/><path d="M22.5 37.5l4 4 7-8" fill="none" stroke="#e3b341" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function Logo({ size = 64, colour = "#1f6b4f" }: { size?: number; colour?: string }) {
  return <SvgXml xml={MARK(colour)} width={size} height={size} accessibilityLabel="danitex" />;
}
