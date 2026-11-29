// The password (docs/signin.md, Settings › Sign-in & security): changed with
// the current one, or a first password added by somebody who signs in with
// codes. A first password wants a recent sign-in, so the person confirms
// it's them first when the API asks (components/ConfirmItsYou). Changing
// it signs out every other device; this phone stays in.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { useConfirmed } from "@/components/ConfirmItsYou";
import { Screen } from "@/components/Screen";
import { Button, ErrorBox, Loading, useText, useToast } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";

export default function Password() {
  const text = useText();
  const st = useSt();
  const toast = useToast();
  const qc = useQueryClient();
  const { confirmed, sheet } = useConfirmed();
  const overview = useQuery({ queryKey: ["me", "signin"], queryFn: () => api.get("/api/v1/auth/me/signin") });
  const has = overview.data?.password ?? true;
  const min = overview.data?.password_min_length ?? 6;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    if (next !== repeat) { setError("The two new passwords don't match."); return; }
    setBusy(true); setError("");
    try {
      await confirmed(() => api.post("/api/v1/auth/me/password", has ? { current, password: next } : { password: next }));
      qc.invalidateQueries({ queryKey: ["me", "signin"] });
      toast(has ? "Password changed. Your other devices are signed out." : "Your password is saved. Your other devices are signed out.");
      router.back();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const field = (label: string, value: string, set: (v: string) => void, complete: "current-password" | "new-password", testID: string) => (
    <>
      <Text style={text.label}>{label}</Text>
      <TextInput value={value} onChangeText={set} secureTextEntry autoCapitalize="none" autoComplete={complete}
        textContentType={complete === "current-password" ? "password" : "newPassword"} style={st.input} accessibilityLabel={label} testID={testID} />
    </>
  );
  return (
    <Screen title={has ? "Change password" : "Add a password"}>
      {overview.isPending ? <Loading /> : (
        <View style={{ paddingHorizontal: gutter, gap: 8 }}>
          {error ? <ErrorBox message={error} /> : null}
          {has ? null : <Text style={[text.muted, { marginBottom: 8 }]}>You sign in with codes. Add a password if you prefer one; codes still work.</Text>}
          {has ? field("Current password", current, setCurrent, "current-password", "password-current") : null}
          {field("New password", next, setNext, "new-password", "password-new")}
          {field("Repeat the new password", repeat, setRepeat, "new-password", "password-repeat")}
          <Text style={text.small}>{`At least ${min} characters. Your other phones and browsers will be signed out.`}</Text>
          <Button kind="primary" label={has ? "Change password" : "Save password"} busy={busy} disabled={(has && !current) || next.length < min || !repeat} onPress={save} style={{ marginTop: 8 }} testID="password-save" />
        </View>
      )}
      {sheet}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 50, fontSize: 16, color: colors.text, backgroundColor: colors.input, marginBottom: 8 },
}));
