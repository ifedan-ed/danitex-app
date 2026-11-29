// The time picker in the web build (screenshots and tests only; the phones
// use TimePicker.tsx): the browser's own <input type="time">, styled as the
// app's field, with the same props and the same "HH:MM" value.
import { createElement } from "react";
import { Text, View } from "react-native";

import { useBrand } from "@/lib/brand";
import { useColors, useScheme } from "@/lib/theme";
import { useDatePickerSt } from "./DatePicker.shared";
import type { TimePickerProps } from "./TimePicker.shared";

export function TimePicker({ label, value, onChange, testID }: TimePickerProps) {
  const b = useBrand();
  const colors = useColors();
  const st = useDatePickerSt();
  const scheme = useScheme();
  return (
    <View>
      <Text style={st.label}>{label}</Text>
      <View style={[st.field, { flex: 0 }]}>
        {createElement("input", {
          type: "time", value, step: 300, "aria-label": label, "data-testid": testID,
          onChange: (e: { target: { value: string } }) => onChange(e.target.value),
          style: { flex: 1, border: "none", outline: "none", background: "transparent", fontSize: 16, color: value ? colors.text : colors.subtle, accentColor: b.primary,
            // The browser draws its own clock button: in the scheme on screen.
            colorScheme: scheme,
            fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif", minHeight: 44 },
        })}
      </View>
    </View>
  );
}
