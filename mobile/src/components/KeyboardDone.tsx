// A Done bar over an iPhone's number pad. The number pad has no key that
// closes it, so on a lab's results table the pad sat over the very field
// being filled with no way off it (iPhone test, 2026-11-21). A field takes
// the bar with inputAccessoryViewID={KEYBOARD_DONE}; the screen draws
// <KeyboardDone /> once. Android's number keys have their own Done key and
// the web has no on-screen pad, so it draws nothing there.
import { InputAccessoryView, Keyboard, Platform, Pressable, Text, View } from "react-native";

import { makeStyles } from "@/lib/theme";

export const KEYBOARD_DONE = "dx-keyboard-done";

/** The id a field passes as inputAccessoryViewID: the bar on iPhone only. */
export const doneBar = Platform.OS === "ios" ? KEYBOARD_DONE : undefined;

export function KeyboardDone() {
  const st = useSt();
  if (Platform.OS !== "ios") return null;
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE}>
      <View style={st.bar}>
        <Pressable onPress={() => Keyboard.dismiss()} hitSlop={8} accessibilityRole="button" testID="keyboard-done">
          <Text style={st.done}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const useSt = makeStyles((colors) => ({
  bar: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.well, borderTopWidth: 1, borderTopColor: colors.border },
  done: { color: colors.primary, fontSize: 16.5, fontWeight: "700" },
}));
