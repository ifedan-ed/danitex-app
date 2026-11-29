// Where you're signed in: every phone and browser holding a sign-in to this
// account here (GET /api/v1/auth/sessions), this one first. Any other one
// can be signed out, or all of them at once, e.g. after a phone is lost.
import { Alert, Platform, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Empty, ErrorBox, Group, Loading, Row, useToast } from "@/components/ui";
import { gutter } from "@/lib/theme";
import { sessionLabel, sortSessions } from "@/features/shared/account";
import { when } from "@/features/shared/when";

/** A yes/no before signing something out; the web build has no Alert. */
function confirm(title: string, yes: () => void) {
  if (Platform.OS === "web") { if (globalThis.confirm?.(title)) yes(); return; }
  Alert.alert(title, undefined, [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: yes }]);
}

export default function Devices() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ["me", "sessions"], queryFn: () => api.get("/api/v1/auth/sessions") });
  const done = (msg: string) => { qc.invalidateQueries({ queryKey: ["me", "sessions"] }); toast(msg); };
  const end = useMutation({
    mutationFn: (family: string) => api.del("/api/v1/auth/sessions/{family}", { params: { family } }),
    onSuccess: () => done("Signed out there"), onError: (e: Error) => toast(e.message, { error: true }),
  });
  const others = useMutation({
    mutationFn: () => api.post("/api/v1/auth/sessions/end-others", undefined),
    onSuccess: () => done("Signed out everywhere else"), onError: (e: Error) => toast(e.message, { error: true }),
  });
  const sessions = sortSessions(list.data ?? []);
  return (
    <Screen title="Where you're signed in" refreshing={list.isRefetching} onRefresh={() => list.refetch()}>
      {list.isPending ? <Loading /> : list.error ? <ErrorBox message={list.error.message} onRetry={() => list.refetch()} /> : sessions.length === 0 ? (
        <Empty icon="phone" title="No sign-ins listed" text="This sign-in was made without a session of its own (a test sign-in), so there is nothing to list." />
      ) : (
        <>
          <Group>
            {sessions.map((s, i) => (
              <Row key={s.family} icon={s.kind === "app" ? "phone" : "grid"} title={sessionLabel(s)} last={i === sessions.length - 1}
                sub={`${s.current ? "This device" : `Last used ${when(s.last_used_at)}`} · since ${when(s.started_at)}`}
                right={s.current ? <Badge tone="ok" label="This one" /> : <Button small kind="danger" label="Sign out" onPress={() => confirm(`Sign out ${sessionLabel(s)}?`, () => end.mutate(s.family))} />} />
            ))}
          </Group>
          {sessions.length > 1 ? (
            <View style={{ padding: gutter }}>
              <Button kind="danger" icon="logout" label="Sign out everywhere else" busy={others.isPending} onPress={() => confirm("Sign out every other phone and browser?", () => others.mutate())} />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}
