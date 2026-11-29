// Screens laid out again when the phone's text size changes.
//
// With the app open, a change of text size in the phone's settings left the
// screens already open drawn in the new size inside the old layout: words
// cut at the top and the bottom, until the app was restarted (cloud test
// 2026-11-20, iOS). React Native's new architecture keeps each text's
// measured layout and does not measure it again for a new text size: the
// surface takes the new size (RCTFabricSurface), but a paragraph already
// laid out keeps its cached content. A text drawn afresh is measured
// afresh, so what is on screen is drawn afresh: the subtree under
// FontScaleRemount is mounted again, once, when the size changes.
//
// The navigation is not lost: a navigator mounted again takes its state
// back from its parent's route (React Navigation keeps the whole tree's
// state at the top). What a screen held only in its own components (a box
// half typed in) goes; marks typed on a mark sheet are kept on the phone
// (useMarkSaver) and come back. A text size changed mid-form is rare;
// screens that cannot be read are not.
import { Fragment, type ReactNode } from "react";
import { useWindowDimensions } from "react-native";

/** Its children, mounted again whenever the phone's text size changes. */
export function FontScaleRemount({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  return <Fragment key={String(fontScale)}>{children}</Fragment>;
}

/** Whether tiles meant two to a row need a row each at this text size: a
 * one-word title ("Attendance", "Assignments") no longer fits half a
 * phone's width from "extra extra extra large" up, and iOS then breaks it
 * mid-word ("Attenda" over "nce", cloud test 2026-11-20). */
export const oneColumnAt = (fontScale: number) => fontScale >= 1.3;
