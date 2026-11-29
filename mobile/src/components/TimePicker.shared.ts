// What the native and web time pickers share (TimePicker.tsx,
// TimePicker.web.tsx): their props and the "HH:MM" value's reading and
// writing, pure so tests hold it. Kept apart so the web build never loads
// the native picker module.

export type TimePickerProps = {
  label: string;
  /** "HH:MM" on a 24-hour clock, "" for none. */
  value: string;
  onChange: (time: string) => void;
  placeholder?: string;
  testID?: string;
};

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "16:05" as people say it: "4:05 pm". "" for anything that is not a time. */
export function timeLabel(time: string): string {
  const m = HHMM.exec(time);
  if (!m) return "";
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "am" : "pm"}`;
}

/** A Date carrying the time's hour and minute in the phone's own zone, for
 * the native picker; 16:00 when no time is chosen yet (after school). */
export function carrier(time: string): Date {
  const m = HHMM.exec(time);
  const d = new Date();
  d.setHours(m ? Number(m[1]) : 16, m ? Number(m[2]) : 0, 0, 0);
  return d;
}

/** The picker's Date back to "HH:MM", by its local hour and minute. */
export function fromCarrier(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}
