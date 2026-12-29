// Choosing a time of day, natively, as DatePicker chooses a day: a field
// that shows the time chosen ("4:00 pm") and opens the phone's own clock.
// Android opens its clock dialog; iOS shows the wheels in a sheet with
// Done. The web build has TimePicker.web.tsx.
//
// The value is "HH:MM" on a 24-hour clock, the API's form. It is a wall
// time with no zone: the picker's Date is only a carrier for the hour and
// minute (built from and read back by its local parts), so a mentor abroad
// who picks 16:00 for a meeting "in Nigerian time" sends 16:00, not their
// own zone's 16:00 shifted.
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { SafeAreaView } from "react-native-safe-area-context";

import { useBrand } from "@/lib/brand";
import { useColors, useScheme } from "@/lib/theme";
import { useDatePickerSt } from "./DatePicker.shared";
import { Icon } from "./Icon";
import { carrier, fromCarrier, timeLabel, type TimePickerProps } from "./TimePicker.shared";
import { tap } from "./ui";

export function TimePicker({ label, value, onChange, placeholder = "Choose a time", testID }: TimePickerProps) {
  const b = useBrand();
  const colors = useColors();
  const st = useDatePickerSt();
  const scheme = useScheme();
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState<Date>(() => carrier(value));

  const open = () => {
    tap();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: carrier(value), mode: "time", is24Hour: false,
        onChange: (e, d) => { if (e.type === "set" && d) onChange(fromCarrier(d)); },
      });
      return;
    }
    setDraft(carrier(value));
    setSheet(true);
  };

  const shown = timeLabel(value);
  return (
    <View>
      <Text style={st.label}>{label}</Text>
      <Pressable onPress={open} style={({ pressed }) => [st.field, { flex: 0 }, pressed && { backgroundColor: colors.well }]}
        accessibilityRole="button" accessibilityLabel={`${label}: ${shown || placeholder}. Change`} testID={testID}>
        <Icon name="clock" size={20} color={shown ? b.primary : colors.subtle} />
        <Text style={[st.value, !shown && { color: colors.subtle }]}>{shown || placeholder}</Text>
      </Pressable>
      {Platform.OS === "ios" ? (
        <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
          <Pressable style={st.scrim} onPress={() => setSheet(false)} accessibilityLabel="Close" />
          <SafeAreaView edges={["bottom", "left", "right"]} style={st.sheet}>
            <View style={st.sheetHead}>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} accessibilityRole="button"><Text style={st.cancel}>Cancel</Text></Pressable>
              <Text style={st.sheetTitle}>{label}</Text>
              <Pressable onPress={() => { onChange(fromCarrier(draft)); setSheet(false); }} hitSlop={8} accessibilityRole="button">
                <Text style={[st.done, { color: b.primary }]}>Done</Text>
              </Pressable>
            </View>
            {/* Five-minute steps, as the website's time box and the API's lengths. */}
            <DateTimePicker value={draft} mode="time" display="spinner" minuteInterval={5} themeVariant={scheme}
              onChange={(_e, d) => { if (d) setDraft(d); }} />
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}
