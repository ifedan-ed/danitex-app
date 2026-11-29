// Asking before a screen with typed words is left. Back (the screen's own,
// the iPhone's swipe, Android's back key) threw away a remark or a notice
// half written with no warning (cloud test 2026-11-20). While `dirty`, the
// screen is not left until the person says to discard what they typed.
// The one guard for every such screen: Remarks, Post a notice, Post work,
// a student's answer, a message (Android cloud test 2026-11-21).
import { useCallback, useState } from "react";
import { Alert, Platform } from "react-native";
import { useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";

/** Ask, then call `go` if the person chooses to discard. React Native's
 * Alert does nothing in a browser (the web build), so there the browser's
 * own confirm asks. */
export function askDiscard(go: () => void) {
  if (Platform.OS === "web") {
    if (globalThis.confirm?.("Discard what you typed?")) go();
    return;
  }
  Alert.alert("Discard what you typed?", undefined, [
    { text: "Keep editing", style: "cancel" },
    { text: "Discard", style: "destructive", onPress: go },
  ]);
}

/** While `dirty`, leaving the screen asks first. */
export function useConfirmLeave(dirty: boolean) {
  const navigation = useNavigation();
  usePreventRemove(dirty, ({ data }) => askDiscard(() => navigation.dispatch(data.action)));
}

/** For a screen whose typed words sit in several parts (a student's answer
 * box on each assignment): each part reports whether it holds unsaved
 * words under its own key, and leaving asks once if any does. */
export function useConfirmLeaveGroup(): (key: string, dirty: boolean) => void {
  const [parts, setParts] = useState<Record<string, boolean>>({});
  useConfirmLeave(Object.values(parts).some(Boolean));
  return useCallback((key: string, dirty: boolean) => {
    setParts((cur) => (!!cur[key] === dirty ? cur : { ...cur, [key]: dirty }));
  }, []);
}
