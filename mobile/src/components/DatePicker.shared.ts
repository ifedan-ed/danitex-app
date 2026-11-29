// What the native and web date pickers share (DatePicker.tsx,
// DatePicker.web.tsx): their props and their look. Kept apart so the web
// build never loads the native picker module.
import { makeStyles, palettes } from "@/lib/theme";

export type DatePickerProps = {
  label: string;
  value: string;
  onChange: (day: string) => void;
  /** Shown when no day is chosen ("Optional", "Choose a day"). */
  placeholder?: string;
  /** Lets the day be taken away again (an optional due date). */
  clearable?: boolean;
  /** The first and last days that may be chosen, YYYY-MM-DD. */
  min?: string;
  max?: string;
  testID?: string;
};

/** The pickers' styles for the scheme on screen (TimePicker uses them too).
 * Light keeps its own field ground and lighter dimming exactly as before;
 * dark takes the palette's field ground and scrim. */
export const useDatePickerSt = makeStyles((colors) => {
  const light = colors === palettes.light;
  return {
    label: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 6 },
    row: { flexDirection: "row", alignItems: "center", gap: 8 },
    field: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, backgroundColor: light ? "#fafcfb" : colors.input },
    value: { color: colors.text, fontSize: 16 },
    clear: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
    scrim: { flex: 1, backgroundColor: light ? "rgba(10,22,16,0.35)" : colors.scrim },
    sheet: { backgroundColor: colors.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 12, paddingBottom: 8 },
    sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, paddingHorizontal: 4 },
    sheetTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
    cancel: { color: colors.muted, fontSize: 16 },
    done: { fontSize: 16, fontWeight: "700" },
  };
});
