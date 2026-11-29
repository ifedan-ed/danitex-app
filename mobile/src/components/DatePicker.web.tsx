// The date picker in the web build (screenshots and tests only; the phones
// use DatePicker.tsx): the browser's own <input type="date">, styled as the
// app's field, with the same props and the same YYYY-MM-DD value, so a
// screen is the same on both.
import { createElement } from "react";
import { Pressable, Text, View } from "react-native";

import { useBrand } from "@/lib/brand";
import { useColors, useScheme } from "@/lib/theme";
import { useDatePickerSt, type DatePickerProps } from "./DatePicker.shared";
import { Icon } from "./Icon";

export function DatePicker({ label, value, onChange, placeholder = "Choose a day", clearable, min, max, testID }: DatePickerProps) {
  const b = useBrand();
  const colors = useColors();
  const st = useDatePickerSt();
  const scheme = useScheme();
  return (
    <View>
      <Text style={st.label}>{label}</Text>
      <View style={st.row}>
        {/* No icon of the app's own here: the browser's date input draws its
            calendar button, and two calendars side by side read as a mistake. */}
        <View style={st.field}>
          {createElement("input", {
            type: "date", value, min, max, "aria-label": label, placeholder, "data-testid": testID,
            onChange: (e: { target: { value: string } }) => onChange(e.target.value),
            style: { flex: 1, border: "none", outline: "none", background: "transparent", fontSize: 16, color: value ? colors.text : colors.subtle, accentColor: b.primary,
              // The browser draws its own calendar button: in the scheme on screen.
              colorScheme: scheme,
              // The app's own sans-serif: an input does not inherit the page's font.
              fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif", minHeight: 44 },
          })}
        </View>
        {clearable && value ? (
          <Pressable onPress={() => onChange("")} style={st.clear} accessibilityRole="button" accessibilityLabel={`Clear ${label}`}>
            <Icon name="x" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
