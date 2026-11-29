// Your name in the forums (the website's /forums/settings,
// web/src/forum/SettingsPage.tsx): the display name others see (never the
// email address) and the @handle they mention you by, checked as the
// server checks them before it is sent (features/learn/forum nameProblems);
// a handle someone else has is the server's to refuse. The muted and
// blocked list is Account's Blocked people, linked from here.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Button, ErrorBox, Group, Loading, Note, Row, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { nameProblems } from "@/features/learn/forum";

export default function ForumName() {
  const qc = useQueryClient();
  const toast = useToast();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const me = useQuery({ queryKey: ["forums", "me"], queryFn: () => api.get("/api/v1/forums/me") });
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  // Filled once from the server; typing is never overwritten by a refetch.
  const [filled, setFilled] = useState(false);
  // Set while drawing (React's way to follow new data), not in an effect.
  if (me.data && !filled) { setName(me.data.display_name); setHandle(me.data.handle); setFilled(true); }
  const issues = nameProblems(name, handle);
  const changed = !!me.data && (name.trim() !== me.data.display_name || handle !== me.data.handle);
  const save = useMutation({
    mutationFn: () => api.put("/api/v1/forums/me", { display_name: name.trim(), handle }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["forums"] }); toast("Saved."); },
  });
  return (
    <Screen title="Your forum name">
      {me.isPending ? <Loading /> : me.error ? <View style={{ paddingHorizontal: gutter }}><ErrorBox message={me.error.message} onRetry={() => me.refetch()} /></View> : (
        <View style={{ gap: 12 }}>
          <View style={{ paddingHorizontal: gutter, gap: 10 }}>
            <View style={st.who}>
              <View style={[st.avatar, { backgroundColor: b.soft }]}><Text style={[st.initial, { color: b.primary }]}>{(name || "?").charAt(0).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700" }}>{name || "…"}</Text>
                <Text style={text.small}>{`@${handle}`}</Text>
              </View>
            </View>
            <Text style={text.label}>Display name</Text>
            <TextInput value={name} onChangeText={setName} style={st.input} maxLength={40} autoCorrect={false} accessibilityLabel="Display name" testID="forum-name" />
            <Text style={text.label}>Handle</Text>
            <TextInput value={handle} onChangeText={(v) => setHandle(v.toLowerCase())} style={st.input} maxLength={30} autoCapitalize="none" autoCorrect={false}
              accessibilityLabel="Handle" testID="forum-handle" />
            {issues.length > 0 ? <Note tone="warn" text={issues.join(" ")} /> : null}
            {save.error ? <ErrorBox message={save.error.message} /> : null}
            <Button kind="primary" label="Save" busy={save.isPending} disabled={issues.length > 0 || !changed} onPress={() => save.mutate()} testID="forum-name-save" />
          </View>
          <Group style={{ marginTop: 12 }}>
            <Row icon="ban" title="Muted and blocked people" last onPress={() => router.push("/account/blocked")} />
          </Group>
        </View>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  who: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 20, fontWeight: "800" },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input },
}));
