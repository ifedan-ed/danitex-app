// Graph paper's drawing and plotting (docs/exams.md, "Graph paper"): the
// website's own file, read across the repo as model.ts is, so a graph
// plotted on a phone is the same graph on a computer and to a marker.
export {
  addSet, bestFit, canAddSet, currentJoin, curve, formatGradient, formatNumber, graphScene, joinPath, loupeView, placeBegin, placeEnd, placeMove,
  readScale, readout, removeTangent, setAxes, setJoin, tangentPath, tangentTriangle, touchPoint, turnBegin, turnEnd, turnMove, turnReadout,
  LOUPE_SPAN,
  type Placing, type Scene, type Turning,
} from "../../../../web/src/drawing/graph";
