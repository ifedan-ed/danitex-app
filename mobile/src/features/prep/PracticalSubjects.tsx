// The practical suite's subjects as rows, each with how many practicals it
// has, opening its topics (prep/practicals/[subject]). Used by the whole
// suite (prep/practicals) and by the computer labs' SQL and spreadsheet
// practicals (learn/labs/computer/practicals), which pass `only` to keep
// the computing subjects. One query key for both, so the suite is fetched
// once.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Badge, Empty, ErrorBox, Group, Loading, Row } from "@/components/ui";

export function usePracticalSuite() {
  return useQuery({ queryKey: ["prep", "practicals"], queryFn: () => api.get("/api/v1/prep/practicals"), staleTime: 5 * 60_000 });
}

export function PracticalSubjects({ q, only }: { q: ReturnType<typeof usePracticalSuite>; only?: readonly string[] }) {
  // A subject with nothing to sit is left out; `only` narrows by slug.
  const list = (q.data ?? []).filter((s) => s.practicals > 0 && (!only || only.includes(s.slug)));
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorBox message={q.error.message} onRetry={() => q.refetch()} />;
  if (list.length === 0) return <Empty icon="flask" title="No practicals yet" text={only ? undefined : "Practicals are being added, subject by subject."} />;
  return (
    <Group>
      {list.map((s, i) => (
        <Row key={s.subject_id} icon="flask" title={s.name} last={i === list.length - 1} testID={`practicals-${s.slug}`}
          right={<Badge label={`${s.practicals}`} tone="brand" />}
          onPress={() => router.push({ pathname: "/prep/practicals/[subject]", params: { subject: String(s.subject_id), name: s.name, count: String(s.practicals) } })} />
      ))}
    </Group>
  );
}
