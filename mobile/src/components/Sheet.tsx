// A panel that slides up over the screen to choose something from a list
// (the session builder's subject, topics, exams), with its title, a close
// button and an optional bar at its foot. Its own KeyboardRoom: a Modal is a
// separate window, so the screen's room for the keyboard does not reach it,
// and a search box at the top would otherwise push the list under the keys.
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PAGE_MAX, useSidePadding } from "@/lib/page";
import { makeStyles, palettes, radius } from "@/lib/theme";
import { Icon } from "./Icon";
import { KeyboardRoom } from "./KeyboardRoom";

export function Sheet({ open, title, onClose, children, footer, tall, testID }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
  /** A fixed tall panel, for long lists, so it does not jump as a search narrows them. */
  tall?: boolean; testID?: string;
}) {
  const st = useSt();
  const insets = useSafeAreaInsets();
  const sides = useSidePadding();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardRoom>
        <Pressable style={st.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={`Close ${title}`} />
        <View style={[st.panel, tall && st.tall, { paddingBottom: footer ? 0 : Math.max(insets.bottom, 12) }, sides]} testID={testID}>
          <View style={st.head}>
            <Text style={st.title} numberOfLines={1} accessibilityRole="header">{title}</Text>
            <Pressable onPress={onClose} style={st.close} accessibilityRole="button" accessibilityLabel={`Close ${title}`} hitSlop={6}>
              <Icon name="x" size={22} />
            </Pressable>
          </View>
          <View style={tall ? { flex: 1 } : { flexShrink: 1 }}>{children}</View>
          {footer ? <View style={[st.foot, { paddingBottom: Math.max(insets.bottom, 12) }]}>{footer}</View> : null}
        </View>
      </KeyboardRoom>
    </Modal>
  );
}

const useSt = makeStyles((colors) => ({
  // Light keeps its own dimming as it was; dark takes the palette's scrim.
  backdrop: { flex: 1, backgroundColor: colors === palettes.light ? "rgba(14,26,20,0.45)" : colors.scrim },
  // It gives way when the keyboard leaves less room than its height (the
  // tutor's sheet, whose box is at its foot), rather than running off the
  // top of the screen with its head and close button.
  panel: { width: "100%", maxWidth: PAGE_MAX, alignSelf: "center", backgroundColor: colors.card, borderTopLeftRadius: radius + 8, borderTopRightRadius: radius + 8, maxHeight: "90%", flexShrink: 1 },
  tall: { height: "86%" },
  head: { flexDirection: "row", alignItems: "center", paddingLeft: 18, paddingRight: 8, paddingTop: 10, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "800" },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  foot: { flexDirection: "row", gap: 10, paddingHorizontal: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
