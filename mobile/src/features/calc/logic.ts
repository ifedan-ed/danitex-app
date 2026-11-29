// The calculator's arithmetic and keys, the website's own files
// (web/src/calc: basic.ts, scientific.ts, expr.ts, graph.ts, keys.ts,
// latex.ts), read across the repo by Metro (metro.config.js, watchFolders)
// rather than copied, so a sum gives the same answer on the phone and on a computer
// and a fix lands on both. Those files import nothing outside web/src/calc.
//
// Only the sheet (CalcSheet.tsx, loaded when the calculator first opens)
// imports this file; a player keeps its state through state.ts alone.
export { calc0, format, pending, press, type Calc, type CalcKey } from "../../../../web/src/calc/basic";
export { evaluate, expression, pressSci, sci0, type Angle, type Sci, type SciKey } from "../../../../web/src/calc/scientific";
export { shortcut } from "../../../../web/src/calc/expr";
export { fieldShortcuts, fromLatex, latexFor, lineHint } from "../../../../web/src/calc/latex";
export {
  addFit, addLine, addSliders, addTable, allMarks, coarse, coords, crossings, fitView, follow, formatValue, graph0, marksOf, moveSlider, niceStep, pan,
  parsePlot, pick, plotAll, removeLine, sample, setCell, setLine, setTableHead, shapeOf, sliderLine, sliderOf, stepText, tableExpression,
  tableFor, tappedOf, tickLabel, toGraph, toPx, view0, zerosOf, zoomAt, fitPlots, homeView, robustRange, yScaleOf,
  type FitKind, type GraphLine, type GraphState, type Mark, type Plot, type Shape, type Size, type SliderSpec, type Tapped, type View,
} from "../../../../web/src/calc/graph";
export {
  basicColumns, basicPad, calcState0, modeLabel, modesFor, sciFunctionColumns, sciFunctions, sciNumberColumns, sciNumbers,
  type CalcMode, type CalcState, type PadKey,
} from "../../../../web/src/calc/keys";
