// A session in the player. Marked meta.sitting so the app's refresh (on
// coming back to the front) never reloads it mid-way; a finished one opens
// its result instead.
import { useQuery } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { ErrorBox, Loading } from "@/components/ui";
import { Player } from "@/features/prep/Player";

export default function SessionScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = useQuery({
    queryKey: ["prep", "session", id],
    queryFn: () => api.get("/api/v1/prep/sessions/{id}", { params: { id } }),
    enabled: id > 0,
    staleTime: Infinity,
    meta: { sitting: true },
  });
  if (q.isPending) return <Screen title="Loading"><Loading /></Screen>;
  if (q.error) return <Screen title="Session"><ErrorBox message={q.error.message} onRetry={() => q.refetch()} /></Screen>;
  if (q.data.finished_at) return <Redirect href={`/prep/result/${id}`} />;
  return <Player session={q.data} />;
}
