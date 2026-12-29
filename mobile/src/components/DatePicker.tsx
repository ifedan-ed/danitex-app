// Choosing a day, natively: a field that shows the day chosen ("Mon 30 Nov
// 2026") and opens the phone's own calendar when tapped. Every date in the
// app is chosen here, never typed as YYYY-MM-DD (people got the format
// wrong, and a typed "31/11" is a refusal from the server after the fact).
//
// Android opens its calendar dialog (DateTimePickerAndroid). iOS shows the
// inline calendar in a sheet with Done, as Calendar and Reminders do. The
// web build (screenshots and tests) has its own file, DatePicker.web.tsx.
// The value is the API's YYYY-MM-DD (lib/dates.ts), "" for none.
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { SafeAreaView } from "react-native-safe-area-context";

import { useBrand } from "@/lib/brand";
import { dateToDay, dayLabel, dayToDate } from "@/lib/dates";
import { useColors, useScheme } from "@/lib/theme";
import { useDatePickerSt, type DatePickerProps } from "./DatePicker.shared";
import { Icon } from "./Icon";
import { tap } from "./ui";

export function DatePicker({ label, value, onChange, placeholder = "Choose a day", clearable, min, max, testID }: DatePickerProps) {
  const b = useBrand();
  const colors = useColors();
  const st = useDatePickerSt();
  const scheme = useScheme();
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState<Date>(new Date());
  const minimumDate = dayToDate(min) ?? undefined;
  const maximumDate = dayToDate(max) ?? undefined;
  const start = () => dayToDate(value) ?? clampToday(minimumDate, maximumDate);

  const open = () => {
    tap();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: start(), mode: "date", minimumDate, maximumDate,
        onChange: (e, d) => { if (e.type === "set" && d) onChange(dateToDay(d)); },
      });
      return;
    }
    setDraft(start());
    setSheet(true);
  };

  return (
    <View>
      <Text style={st.label}>{label}</Text>
      <View style={st.row}>
        <Pressable onPress={open} style={({ pressed }) => [st.field, pressed && { backgroundColor: colors.well }]}
          accessibilityRole="button" accessibilityLabel={`${label}: ${value ? dayLabel(value) : placeholder}. Change`} testID={testID}>
          <Icon name="calendar" size={20} color={value ? b.primary : colors.subtle} />
          <Text style={[st.value, !value && { color: colors.subtle }]}>{value ? dayLabel(value) : placeholder}</Text>
        </Pressable>
        {clearable && value ? (
          <Pressable onPress={() => onChange("")} style={st.clear} accessibilityRole="button" accessibilityLabel={`Clear ${label}`} hitSlop={6}>
            <Icon name="x" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {Platform.OS === "ios" ? (
        <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
          <Pressable style={st.scrim} onPress={() => setSheet(false)} accessibilityLabel="Close" />
          <SafeAreaView edges={["bottom", "left", "right"]} style={st.sheet}>
            <View style={st.sheetHead}>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} accessibilityRole="button"><Text style={st.cancel}>Cancel</Text></Pressable>
              <Text style={st.sheetTitle}>{label}</Text>
              <Pressable onPress={() => { onChange(dateToDay(draft)); setSheet(false); }} hitSlop={8} accessibilityRole="button">
                <Text style={[st.done, { color: b.primary }]}>Done</Text>
              </Pressable>
            </View>
            <DateTimePicker value={draft} mode="date" display="inline" accentColor={b.primary} themeVariant={scheme}
              minimumDate={minimumDate} maximumDate={maximumDate} onChange={(_e, d) => { if (d) setDraft(d); }} />
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}

/** Today, kept inside the allowed days, where the calendar opens when no
 * day is chosen yet. */
function clampToday(min?: Date, max?: Date): Date {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  if (min && now < min) return min;
  if (max && now > max) return max;
  return now;
}
