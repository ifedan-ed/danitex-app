// The app's Modal: React Native's, with night reading's tint laid over it
// (components/NightTint). A modal opens in a window of its own above the
// app, where the tint at the root does not reach, so a sheet or a zoomed
// picture would otherwise glare white at night. Every screen takes Modal
// from here (night-reading.test.tsx checks none takes it from react-native).
//
// Over a see-through modal (a sheet with the screen dimmed behind it) the
// screen behind is tinted twice while it is open: a little deeper amber
// under the dimming, which is better than an untinted sheet.
//
// The window of its own needs its own gesture handlers' root too, or a
// drawing's stroke in a modal (the drawing pad) has no native pan on
// Android (components/StrokeSurface.tsx).
import type { ModalProps } from "react-native";
import { Modal as NativeModal } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { NightTint } from "./NightTint";

export function Modal({ children, ...props }: ModalProps) {
  return (
    <NativeModal {...props}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        {children}
        <NightTint />
      </GestureHandlerRootView>
    </NativeModal>
  );
}
