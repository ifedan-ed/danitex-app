// Blocked people: everyone this account has blocked or muted in the forums
// and study groups (GET /api/v1/forums/me/blocks), each with the way to
// undo it. Blocking itself is on a post's "…" (features/learn/ForumParts);
// what a block hides is the server's work (docs/forum.md), so undoing one
// here only has to ask for every forum list again.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Text } from "react-native";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Button, Empty, ErrorBox, Group, Loading, Row, useText, useToast } from "@/components/ui";
import { blockLine } from "@/features/learn/forum";
import { gutter } from "@/lib/theme";

export default function Blocked() {
  const text = useText();
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ["forums", "blocks"], queryFn: () => api.get("/api/v1/forums/me/blocks") });
  const undo = useMutation({
    mutationFn: (handle: string) => api.del("/api/v1/forums/people/{handle}/block", { params: { handle } }),
    // Every forum list under "forums", this one included.
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["forums"] }); toast("Done. You will see their posts again."); },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  const people = list.data ?? [];
  return (
    <Screen title="Blocked people" refreshing={list.isRefetching} onRefresh={() => list.refetch()} testID="blocked-people">
      {list.isPending ? <Loading /> : list.error ? <ErrorBox message={list.error.message} onRetry={() => list.refetch()} /> : people.length === 0 ? (
        <Empty icon="ban" title="You have blocked nobody" text="To block someone in the forums, tap the three dots on one of their posts and choose Block." />
      ) : (
        <>
          <Text style={[text.muted, { paddingHorizontal: gutter, paddingBottom: 12 }]}>
            You do not see what these people write in the forums and study groups. They are not told.
          </Text>
          <Group>
            {people.map((p, i) => (
              <Row key={p.handle} icon="user" title={p.name} sub={blockLine(p.handle, p.kind, p.at)} last={i === people.length - 1}
                right={<Button small label={p.kind === "block" ? "Unblock" : "Unmute"} busy={undo.isPending && undo.variables === p.handle}
                  onPress={() => undo.mutate(p.handle)} testID={`unblock-${p.handle}`} />} />
            ))}
          </Group>
        </>
      )}
    </Screen>
  );
}
