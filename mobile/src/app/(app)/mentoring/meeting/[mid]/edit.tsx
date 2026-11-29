// Editing a meeting (the mentor's, or a manager's): its day and time, length,
// topic, agenda, the manager asked to join and its link, in the booking form.
// The managers to choose from are the mentoring's own, as when booking.
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { ErrorBox, Loading } from "@/components/ui";
import { MeetingForm } from "@/features/mentoring/MeetingForm";

export default function EditMeeting() {
  const mid = Number(useLocalSearchParams<{ mid: string }>().mid);
  const q = useQuery({ queryKey: ["mentoring", "meeting", mid], queryFn: () => api.get("/api/v1/mentoring-meetings/{mid}", { params: { mid } }), enabled: mid > 0 });
  const m = q.data?.meeting;
  const editable = !!(q.data?.can_edit && m && m.status === "scheduled" && !m.over);
  const id = m?.assignment_id ?? 0;
  // Same key as the mentoring's own screen, so coming from it costs nothing.
  const one = useQuery({ queryKey: ["mentoring", "one", id], queryFn: () => api.get("/api/v1/mentoring/{id}", { params: { id } }), enabled: editable });
  if (editable && m && one.data) return <MeetingForm meeting={m} mentorshipId={id} managers={one.data.managers ?? []} />;
  const error = q.error ?? one.error;
  return (
    <Screen title="Edit the meeting">
      {q.isPending || (editable && one.isPending) ? <Loading />
        : <ErrorBox message={error?.message ?? "This meeting cannot be edited."} onRetry={error ? () => { q.refetch(); one.refetch(); } : undefined} />}
    </Screen>
  );
}
