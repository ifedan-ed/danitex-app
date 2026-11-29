// Joining a study group with its invite code, as the website's
// JoinByCodeDialog (web/src/forum/GroupsPage.tsx): once ten letters are
// typed the group is looked up and shown (its name and size, or why the
// code does not work), and only then can it be joined. It used to join on
// the spot, so a mistyped code that matched another group joined that one
// without the learner seeing which. Used on Study groups and on a private
// group's page for someone who is not in it (the website's "I have a code").
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Button, Card, Note, useText, useToast } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { inviteCode } from "./forum";

export function JoinByCode() {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [typed, setTyped] = useState("");
  const toast = useToast();
  const qc = useQueryClient();
  const code = inviteCode(typed);
  const preview = useQuery({
    queryKey: ["forums", "invite", code], enabled: !!code, retry: false,
    queryFn: () => api.get("/api/v1/forums/invites/{code}", { params: { code: code ?? "" } }),
  });
  const join = useMutation({
    mutationFn: () => api.post("/api/v1/forums/groups/join-by-code", { code: code ?? "" }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["forums", "groups"] });
      qc.invalidateQueries({ queryKey: ["forums", "group", r.group_id] });
      setTyped("");
      toast(r.status === "active" ? "You're in." : "Asked. The group's owner will decide.");
      router.push(`/forums/group/${r.group_id}`);
    },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  const g = code ? preview.data : undefined;
  const already = g?.my_status === "active";
  return (
    <View style={{ gap: 8 }}>
      <TextInput value={typed} onChangeText={setTyped} placeholder="Invite code: ABCDE-FGHJK" placeholderTextColor={colors.subtle} autoCapitalize="characters"
        autoCorrect={false} style={st.input} accessibilityLabel="Invite code" maxLength={14} testID="join-code" />
      {g ? (
        <Card style={{ gap: 4 }} testID="join-code-preview">
          <Text style={st.name}>{g.name}</Text>
          <Text style={text.small}>{`${g.members} of ${g.max_members} members${already ? " · you are already in" : ""}`}</Text>
        </Card>
      ) : null}
      {code && preview.error ? <Note tone="warn" text={preview.error.message} /> : null}
      {code ? (
        already ? <Button label="Open the group" icon="users" onPress={() => router.push(`/forums/group/${g!.id}`)} />
          : <Button kind="primary" icon="users" label="Join group" busy={join.isPending} disabled={!g} onPress={() => join.mutate()} testID="join-code-go" />
      ) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 46, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  name: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
}));
