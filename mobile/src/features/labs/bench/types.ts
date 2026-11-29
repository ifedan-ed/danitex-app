// What every science bench is handed (web/src/labs/LabBench.tsx, the same
// contract): the practical, its own lab settings, the learner's table as it
// stands, and onRecord to write a reading into a cell. From the table on,
// everything is the practical as it always was (PracticalCard). A bench of
// a lab with a guide also gets the part the step in hand is about (`focus`)
// and tells the guide what the learner did (`onEvent`, guide.ts).
import type { ComponentType } from "react";

import type { Practical } from "@/api/prep";
import type { StoredFigure } from "./construction";
import type { BenchEvent } from "./guide";

export type Lab = NonNullable<Practical["lab"]>;
export type LabKind = Lab["kind"];

export interface BenchProps<L> {
  practical: Practical;
  lab: L;
  /** The learner's table as it stands, rows × columns. */
  table: readonly (readonly string[])[];
  onRecord: (row: number, column: number, value: string) => void;
  /** A construction sheet: the learner's drawing so far, and each change
   * to it, which the practical keeps with its answer. */
  drawing?: StoredFigure | null;
  onDrawing?: (drawing: StoredFigure) => void;
  focus?: string;
  onEvent?: (event: BenchEvent) => void;
}

/** A bench for one kind: its settings are the lab's field of that name. */
export type Bench<K extends Exclude<LabKind, "graph_paper">> = ComponentType<BenchProps<NonNullable<Lab[K]>>>;
