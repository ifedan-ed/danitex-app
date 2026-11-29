// Booking a meeting for one mentoring (the mentor's, or a manager's): the
// form opens with the organisation's managers to choose from, read from the
// mentoring itself.
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { ErrorBox, Loading } from "@/components/ui";
import { MeetingForm } from "@/features/mentoring/MeetingForm";

export default function BookMeeting() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = useQuery({ queryKey: ["mentoring", "one", id], queryFn: () => api.get("/api/v1/mentoring/{id}", { params: { id } }), enabled: id > 0 });
  if (q.data?.can.book) return <MeetingForm mentorshipId={id} managers={q.data.managers ?? []} />;
  return (
    <Screen title="Book a meeting">
      {q.isPending ? <Loading /> : <ErrorBox message={q.error?.message ?? "Your mentor books the meetings. Ask them in your conversation."} onRetry={q.error ? () => q.refetch() : undefined} />}
    </Screen>
  );
}
