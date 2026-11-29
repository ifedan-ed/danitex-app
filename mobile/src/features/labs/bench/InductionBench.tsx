// The induction bench on the phone, by its mode (the website's
// web/src/labs/InductionBench.tsx): a magnet and a coil, or the
// demountable transformer.
import type { InductionLab } from "./induction";
import { MagnetCoilBench } from "./MagnetCoilBench";
import { TransformerBench } from "./TransformerBench";
import type { BenchProps } from "./types";

export function InductionBench({ lab, now, ...rest }: BenchProps<InductionLab> & { now?: () => number }) {
  if (lab.mode === "magnet_coil" && lab.magnet_coil) return <MagnetCoilBench {...rest} lab={lab.magnet_coil} now={now} />;
  if (lab.mode === "transformer" && lab.transformer) return <TransformerBench {...rest} lab={lab.transformer} />;
  return null;
}
