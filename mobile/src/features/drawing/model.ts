// The drawing pad's document and rules, the website's own file
// (web/src/drawing/model.ts), read across the repo by Metro
// (metro.config.js, watchFolders) as the calculator's are: a drawing made
// on a phone opens on a computer exactly as it was, and the server checks
// one shape (internal/drawings). That file imports nothing.
import * as Crypto from "expo-crypto";

import { newKey } from "../../../../web/src/drawing/model";

export {
  change, cleared, emptyDrawing, erase, finish, full, graphToPage, gridPath, hasInk, itemPath, labelAnchor, labelLayout, measure, plotted, readDrawing, redo,
  startHistory, tangents, undo, withGraph, withPaper, worthKeeping,
  BIG, GRID_INK, INK, LABEL_SIZE, LIMITS, PAGE_H, PAGE_W, PAPER, SMALL, WIDTHS,
  type Background, type Drawing, type Graph, type History, type Item, type Join, type LabelLayout, type Kind, type Series, type Tangent,
} from "../../../../web/src/drawing/model";

/** A new drawing's key, from the phone's own random source. */
export function drawingKey(): string {
  return newKey((b) => {
    b.set(Crypto.getRandomBytes(b.length));
    return b;
  });
}
