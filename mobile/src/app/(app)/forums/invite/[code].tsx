// A study group's invite opened in the app (a link to
// /forums/invites/<code>, lib/links): the group the code is for, as the
// website's "Join with an invite code" shows it before joining
// (web/src/forum/GroupsPage.tsx JoinByCodeDialog), then Join, which lets
// this person straight in. Someone already in it is taken to the group.
import { Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, ErrorBox, Loading, Note, useText, useToast } from "@/components/ui";
import { gutter } from "@/lib/theme";
import { inviteCode } from "@/features/learn/forum";

export default function Invite() {
  const text = useText();
  const code = inviteCode(String(useLocalSearchParams<{ code: string }>().code ?? ""));
  const qc = useQueryClient();
  const toast = useToast();
  const g = useQuery({ queryKey: ["forums", "invite", code], queryFn: () => api.get("/api/v1/forums/invites/{code}", { params: { code: code ?? "" } }), enabled: !!code, retry: false });
  const join = useMutation({
    mutationFn: () => api.post("/api/v1/forums/groups/join-by-code", { code: code ?? "" }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["forums", "groups"] });
      qc.invalidateQueries({ queryKey: ["forums", "group", r.group_id] });
      toast(r.status === "active" ? "You're in." : "Asked. The group's owner will decide.");
      router.replace(`/forums/group/${r.group_id}`);
    },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  const d = g.data;
  return (
    <Screen title="Invite to a group">
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        {!code ? <ErrorBox message="That is not an invite code." /> : g.isPending ? <Loading /> : g.error || !d ? <ErrorBox message={g.error?.message ?? "This invite could not be opened."} onRetry={() => g.refetch()} /> : (
          <>
            <Card style={{ gap: 8 }} testID="invite-group">
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                <Badge tone={d.visibility === "public" ? "info" : "neutral"} label={d.visibility === "public" ? "Public" : "Private"} />
                {(d.subjects ?? []).map((s) => <Badge key={s.id} tone="brand" label={s.name} />)}
              </View>
              <Text style={text.h2}>{d.name}</Text>
              {d.description ? <Text style={text.muted}>{d.description}</Text> : null}
              <Text style={text.small}>{`Run by ${d.owner.name} · ${d.members} of ${d.max_members} members`}</Text>
            </Card>
            {d.my_status === "active" ? (
              <>
                <Note tone="ok" text="You're already in this group." />
                <Button kind="primary" icon="users" label="Open the group" onPress={() => router.replace(`/forums/group/${d.id}`)} />
              </>
            ) : (
              <Button kind="primary" icon="users" label={d.members >= d.max_members ? "Group is full" : "Join the group"} busy={join.isPending}
                disabled={d.members >= d.max_members} onPress={() => join.mutate()} testID="invite-join" />
            )}
          </>
        )}
      </View>
    </Screen>
  );
}
