// An email for an account made with a phone number (docs/signin.md, "A
// phone and an email on one account"): typed, then the code emailed to it.
// The address becomes the one the account goes by, and emailed codes sign
// in too. It wants a recent sign-in: the person confirms it's them first
// when the API asks. An account that has an email already has it changed
// by support, as on the website (the API answers email_set).
import { useState } from "react";
import { Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { useConfirmed } from "@/components/ConfirmItsYou";
import { Screen } from "@/components/Screen";
import { Field } from "@/components/SignInParts";
import { Button, Card, ErrorBox, useText, useToast } from "@/components/ui";
import { gutter } from "@/lib/theme";

export default function Email() {
  const text = useText();
  const qc = useQueryClient();
  const toast = useToast();
  const { confirmed, sheet } = useConfirmed();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const send = () => run(async () => {
    await confirmed(() => api.post("/api/v1/auth/me/email", { email: email.trim().toLowerCase() }));
    setCode(""); setSent(true);
  });
  const verify = () => run(async () => {
    await api.post("/api/v1/auth/me/email/verify", { code: code.trim() });
    await qc.invalidateQueries({ queryKey: ["me"] });
    toast("Your email is added. You can sign in with it too.");
    router.back();
  });
  return (
    <Screen title="Add an email">
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        {error ? <ErrorBox message={error} /> : null}
        <Text style={text.muted}>Add an email to sign in with it too, and to get your results and notices by email.</Text>
        {!sent ? (
          <Card style={{ gap: 8 }}>
            <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
              autoComplete="email" textContentType="emailAddress" onSubmitEditing={send} testID="email-address" />
            <Button kind="primary" icon="mail" label="Email me a code" busy={busy} disabled={!email.includes("@")} onPress={send} testID="email-send" />
          </Card>
        ) : (
          <Card style={{ gap: 8 }}>
            <Text style={text.body}>{`We've sent a code to ${email.trim()}. Check your spam folder if it isn't there.`}</Text>
            <Field label="The code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode"
              autoComplete="one-time-code" maxLength={12} autoFocus onSubmitEditing={verify} testID="email-code" />
            <Button kind="primary" icon="check" label="Confirm email" busy={busy} disabled={!code.trim()} onPress={verify} />
            <Button label="Send the code again" disabled={busy} onPress={send} />
            <Button label="Use another address" disabled={busy} onPress={() => setSent(false)} />
          </Card>
        )}
      </View>
      {sheet}
    </Screen>
  );
}
