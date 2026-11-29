// Booking a meeting, or editing one (docs/mentoring.md;
// web/src/mentoring/MeetingForm.tsx): the day and time in Nigerian time,
// the length, the topic, the agenda, a manager to join, and the link of the
// call it is held on (Google Meet, Zoom, WhatsApp: people meet outside the
// app). A screen of its own on the phone, where the website has a side
// sheet: the keyboard and the pickers need the room.
import { useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { DatePicker } from "@/components/DatePicker";
import { KeyboardRoom, useFieldInView } from "@/components/KeyboardRoom";
import { Screen } from "@/components/Screen";
import { TimePicker } from "@/components/TimePicker";
import { Button, Card, useText, useToast } from "@/components/ui";
import { gutter } from "@/lib/theme";
import { ChoiceField, Field } from "@/features/scholarships/parts";
import { lagosParts, lagosToday, lengthLabel, lengths, linkProblem, meetingBody, meetingReady, type Meeting } from "./rules";

type Person = { id: number; name: string };

export function MeetingForm({ mentorshipId, meeting, managers }: {
  mentorshipId: number;
  /** The meeting being edited; none when booking. */
  meeting?: Meeting;
  managers: readonly Person[];
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const text = useText();
  const scroll = useRef<ScrollView>(null);
  const inView = useFieldInView(scroll);
  const [day0, time0] = meeting ? lagosParts(meeting.starts_at) : ["", "16:00"];
  const [date, setDate] = useState(day0);
  const [time, setTime] = useState(time0);
  const [minutes, setMinutes] = useState(meeting?.minutes ?? 45);
  const [topic, setTopic] = useState(meeting?.topic ?? "");
  const [agenda, setAgenda] = useState(meeting?.agenda ?? "");
  const [manager, setManager] = useState(meeting?.manager?.id ?? 0);
  const [link, setLink] = useState(meeting?.link ?? "");
  const badLink = linkProblem(link);
  const save = useMutation({
    // An edit is a full replace (the API's PATCH), so the same body goes
    // either way, the link included even when emptied.
    mutationFn: () => {
      const body = meetingBody({ date, time, minutes, topic, agenda, manager, link });
      return meeting
        ? api.patch("/api/v1/mentoring-meetings/{mid}", body, { params: { mid: meeting.id } })
        : api.post("/api/v1/mentoring/{id}/meetings", body, { params: { id: mentorshipId } });
    },
    onSuccess: async () => {
      // The list it came from and the meeting itself, so Back shows the change.
      await qc.invalidateQueries({ queryKey: ["mentoring"] });
      toast(meeting ? "Meeting saved. Everybody in it is emailed the calendar file." : "Meeting booked. Everybody in it is emailed the calendar file.");
      router.back();
    },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <Screen title={meeting ? "Edit the meeting" : "Book a meeting"} scroll={false} testID="meeting-form">
      <KeyboardRoom>
        <ScrollView ref={scroll} {...inView} contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
        <Text style={text.small}>Times are Nigerian time (WAT). Everybody in it gets an email with a calendar file, and a reminder the day before.</Text>
        <Card style={st.card}>
          <DatePicker label="Day" value={date} onChange={setDate} min={lagosToday()} testID="meeting-day" />
          <View style={st.row}>
            <View style={{ flex: 1 }}><TimePicker label="Time (Nigerian)" value={time} onChange={setTime} testID="meeting-time" /></View>
            <View style={{ flex: 1 }}>
              <ChoiceField label="Length" value={String(minutes)} onChange={(v) => setMinutes(Number(v))} testID="meeting-length"
                options={lengths.map((n) => ({ value: String(n), label: lengthLabel(n) }))} />
            </View>
          </View>
          <Field label="Topic" value={topic} onChangeText={setTopic} maxLength={160} testID="meeting-topic"
            hint="For example: choosing a course, JAMB subjects, applying abroad." />
          <Field label="Agenda" optional multiline value={agenda} onChangeText={setAgenda} maxLength={4000} testID="meeting-agenda"
            hint="What you will talk about, one point a line." />
          {managers.length > 0 ? (
            <ChoiceField label="A manager to join too" optional value={String(manager)} onChange={(v) => setManager(Number(v))} testID="meeting-manager"
              options={[{ value: "0", label: "Nobody else" }, ...managers.map((p) => ({ value: String(p.id), label: p.name }))]} />
          ) : null}
          <Field label="Meeting link" optional value={link} onChangeText={setLink} maxLength={500} testID="meeting-link"
            placeholder="https://meet.google.com/…" keyboardType="url" autoCapitalize="none" autoCorrect={false}
            error={badLink || undefined} />
        </Card>
        <Button kind="primary" label={meeting ? "Save" : "Book it"} busy={save.isPending} disabled={!meetingReady({ date, time, topic, link })}
          onPress={() => save.mutate()} testID="meeting-save" />
        <Button label="Cancel" onPress={() => router.back()} />
        </ScrollView>
      </KeyboardRoom>
    </Screen>
  );
}

const st = StyleSheet.create({
  body: { padding: gutter, gap: 12, paddingBottom: 40 },
  card: { gap: 14 },
  row: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
});
