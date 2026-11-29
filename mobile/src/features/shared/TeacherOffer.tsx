// An invitation to be a danitex teacher, for somebody who already had an
// account (the website's web/src/account/TeacherOffer.tsx; docs/question-bank.md,
// "Who edits what"): nothing is given until it is accepted, and accepting
// makes the account a teacher for the subjects offered. Its email links to
// the website's account page, but someone who reads it on the phone can
// answer it here too. Draws nothing when no invitation is waiting.
import { Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Button, Card, useText, useToast } from "@/components/ui";
import { gutter } from "@/lib/theme";

export function TeacherOffer() {
  const qc = useQueryClient();
  const toast = useToast();
  const text = useText();
  const q = useQuery({ queryKey: ["me", "teacher-offer"], queryFn: () => api.get("/api/v1/auth/me/teacher-offer") });
  const answer = useMutation({
    mutationFn: async (yes: boolean) => {
      if (yes) await api.post("/api/v1/auth/me/teacher-offer/accept", {});
      else await api.del("/api/v1/auth/me/teacher-offer");
    },
    onSuccess: (_, yes) => {
      toast(yes ? "You are a danitex teacher" : "Invitation declined");
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  const offer = q.data?.offer;
  if (!offer) return null;
  const subjects = (offer.subjects ?? []).map((s) => s.name).join(", ");
  const busy = (yes: boolean) => answer.isPending && answer.variables === yes;
  return (
    <Card style={{ gap: 10, marginHorizontal: gutter, marginTop: 12 }} testID="teacher-offer">
      <Text style={text.h2}>Be a danitex teacher?</Text>
      {offer.invited_by ? <Text style={text.small}>{`Invited by ${offer.invited_by}`}</Text> : null}
      {subjects ? <Text style={text.muted}>{subjects}</Text> : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button small kind="primary" icon="check" label="Accept" style={{ flex: 1 }} busy={busy(true)} disabled={answer.isPending}
          onPress={() => answer.mutate(true)} testID="teacher-accept" />
        <Button small icon="x" label="Decline" style={{ flex: 1 }} busy={busy(false)} disabled={answer.isPending}
          onPress={() => answer.mutate(false)} testID="teacher-decline" />
      </View>
    </Card>
  );
}
