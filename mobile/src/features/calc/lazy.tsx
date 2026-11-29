// The calculator sheet as the players use it, loaded on first use: the
// sheet, its three modes and their mathematics (CalcSheet.tsx and what it
// imports) are only required, and so only run, the first time the
// calculator opens. Hermes keeps one bundle on the phone, so this saves
// the work of starting those modules up with every player, not bytes.
// The maths fields' MathLive (a megabyte of text, components/mathfield)
// comes with the sheet, so a player that never opens it never touches it.
//
// A require inside the loader rather than import(): Metro puts the module
// in the one bundle either way, and Jest (which runs the screens' tests)
// cannot run import() without an experimental flag.
import { lazy, Suspense, useState, type ComponentProps } from "react";

const Sheet = lazy(async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const m = require("./CalcSheet") as typeof import("./CalcSheet");
  return { default: m.CalcSheet };
});
const Warm = lazy(async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const m = require("./CalcSheet") as typeof import("./CalcSheet");
  return { default: m.CalcWarm };
});

type Props = ComponentProps<typeof import("./CalcSheet").CalcSheet>;

export function CalcSheet(props: Props) {
  // Mounted from the first opening on, so closing it never unloads it.
  const [wanted, setWanted] = useState(props.open);
  if (props.open && !wanted) setWanted(true);
  if (!wanted) return null;
  return (
    <Suspense fallback={null}>
      {/* Where graphing is offered, one maths web view is kept warm from
          the first opening, closed or not, so a graph line's field (one web
          view each) starts in a web view process already running, with no
          blank moment, the first time and each time after. */}
      {props.modes.includes("graphing") ? <Warm /> : null}
      <Sheet {...props} />
    </Suspense>
  );
}
