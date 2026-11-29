// Deleting your account, in the app (docs/core.md, "Deleting your account").
// Apple asks apps that make accounts to let them be deleted in the app
// (App Store guideline 5.1.1(v)), and the owner wants nobody sent to the
// website for it. The same API and rules as the website: what goes and
// what stays said first, the word DELETE, a recent sign-in (the person
// confirms it's them when the API asks); then every sign-in ends, this
// phone's too, and the account goes after the grace days unless the
// person signs in again before then.
import { useState } from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { useConfirmed } from "@/components/ConfirmItsYou";
import { Screen } from "@/components/Screen";
import { Field } from "@/components/SignInParts";
import { Button, Card, ErrorBox, Loading, Note, useText } from "@/components/ui";
import { useSession } from "@/lib/session";
import { gutter } from "@/lib/theme";
import { dueWords } from "@/features/shared/account";

export default function DeleteAccount() {
  const text = useText();
  const { signOut } = useSession();
  const { confirmed, sheet } = useConfirmed();
  const plan = useQuery({ queryKey: ["me", "deletion"], queryFn: () => api.get("/api/v1/auth/me/delete") });
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async () => {
    setBusy(true); setError("");
    try {
      await confirmed(() => api.post("/api/v1/auth/me/delete", { confirm: "DELETE" }));
      // Every sign-in of the account has ended on the server; this forgets
      // it here, with everything the person left on the phone.
      await signOut();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const p = plan.data;
  const blocked = p?.blocked ?? [];
  return (
    <Screen title="Delete my account">
      {plan.isPending ? <Loading /> : plan.error || !p ? <ErrorBox message={plan.error?.message ?? "Could not be read."} onRetry={() => plan.refetch()} /> : (
        <View style={{ paddingHorizontal: gutter, gap: 12 }}>
          {error ? <ErrorBox message={error} /> : null}
          <Text style={text.body}>Deleting your account removes your sign-in and your own data: your name, emails, settings, sessions, tutor chats, library highlights and Prep practice, and your forum name becomes Deleted account.</Text>
          <Text style={text.muted}>It does not delete what schools recorded about you: your student records, results, attendance and the work you handed in stay with each school, no longer linked to you.</Text>
          <Text style={text.muted}>{`It happens ${p.grace_days} days after you ask, on ${dueWords(p.grace_days)}. Signing in before then keeps your account as it is.`}</Text>
          {blocked.length ? (
            <Card style={{ gap: 6 }}>
              <Text style={text.h2}>Your account can’t be deleted yet</Text>
              {blocked.map((b) => <Text key={b} style={text.body}>{`• ${b}`}</Text>)}
            </Card>
          ) : p.pending ? <Note tone="warn" text="Your account is already due to be deleted." /> : (
            <Card style={{ gap: 8 }}>
              <Field label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoComplete="off" testID="delete-confirm" />
              <Text style={text.small}>You are signed out on every phone and browser at once.</Text>
              <Button kind="danger" icon="trash" label="Delete my account" busy={busy} disabled={typed.trim() !== "DELETE"} onPress={go} testID="delete-go" />
            </Card>
          )}
        </View>
      )}
      {sheet}
    </Screen>
  );
}
