// A practical's virtual lab on the phone (docs/labs-and-atlas.md): the
// apparatus drawn with react-native-svg and worked by touch, by the kind the
// practical names, as web/src/labs/LabBench.tsx does on the website. What a
// learner reads off it goes into the practical's own table through
// onRecord. A kind this app does not know draws nothing: the practical can
// still be answered from its table, so an older app keeps working when the
// bank gains a new kind of bench.
import type { ComponentType } from "react";

import type { Practical } from "@/api/prep";
import { CalorimetryBench } from "./CalorimetryBench";
import { ChromatographyBench } from "./ChromatographyBench";
import { ConstructionBench } from "./ConstructionBench";
import { ElectrolysisBench } from "./ElectrolysisBench";
import { EnzymesBench } from "./EnzymesBench";
import { FoodTestsBench } from "./FoodTestsBench";
import { GMCounterBench } from "./GMCounterBench";
import { HookeBench } from "./HookeBench";
import { InductionBench } from "./InductionBench";
import { LensBench } from "./LensBench";
import { MirrorBench } from "./MirrorBench";
import { MicroscopeBench } from "./MicroscopeBench";
import { MomentsBench } from "./MomentsBench";
import { OhmBench } from "./OhmBench";
import { OsmosisBench } from "./OsmosisBench";
import { PendulumBench } from "./PendulumBench";
import { PhotoelectricBench } from "./PhotoelectricBench";
import { PhotosynthesisBench } from "./PhotosynthesisBench";
import { PrismBench } from "./PrismBench";
import { ResonanceBench } from "./ResonanceBench";
import { RatesBench } from "./RatesBench";
import { RefractionBench } from "./RefractionBench";
import { SaltsBench } from "./SaltsBench";
import { SlideWireBench } from "./SlideWireBench";
import { SpringBench } from "./SpringBench";
import { TitrationBench } from "./TitrationBench";
import type { BenchProps, Lab, LabKind } from "./types";

// Each kind's bench. graph_paper is not here: it is the practical's own
// graph, drawn by PracticalCard where the points are plotted.
const benches: Partial<Record<LabKind, ComponentType<BenchProps<never>>>> = {
  pendulum: PendulumBench, ohm: OhmBench, titration: TitrationBench, food_tests: FoodTestsBench, osmosis: OsmosisBench,
  hooke: HookeBench, refraction: RefractionBench, moments: MomentsBench, rates: RatesBench, salts: SaltsBench,
  electrolysis: ElectrolysisBench, microscope: MicroscopeBench, photosynthesis: PhotosynthesisBench, enzymes: EnzymesBench,
  calorimetry: CalorimetryBench,
  prism: PrismBench,
  resonance_tube: ResonanceBench,
  photoelectric: PhotoelectricBench,
  chromatography: ChromatographyBench, lens: LensBench, slide_wire: SlideWireBench, spring_oscillation: SpringBench,
  concave_mirror: MirrorBench,
  induction: InductionBench,
  gm_counter: GMCounterBench,
  construction: ConstructionBench,
} as Partial<Record<LabKind, ComponentType<BenchProps<never>>>>;

/** Whether this app draws a bench for the practical's lab. */
export function hasBench(p: Practical): boolean {
  const lab = p.lab;
  return !!lab && !!benches[lab.kind] && !!lab[lab.kind as keyof Lab];
}

export function LabBench({ practical, ...rest }: Omit<BenchProps<unknown>, "lab"> & { practical: Practical }) {
  const lab = practical.lab;
  if (!lab) return null;
  const Draw = benches[lab.kind];
  const settings = lab[lab.kind as keyof Lab];
  if (!Draw || !settings || typeof settings !== "object") return null;
  return <Draw practical={practical} lab={settings as never} {...rest} />;
}
