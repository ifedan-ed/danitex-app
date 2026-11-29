// The authenticator app, two-step sign-in's second step (docs/signin.md,
// Settings › Sign-in & security): set up with the key the API makes (the
// otpauth link opens an authenticator app on this same phone; the key can
// be typed into one elsewhere), confirmed with the app's first code; then
// recovery codes, shown once; and removed, unless danitex asks a second
// step of everyone (two_step_forced). Each wants a recent sign-in but the
// first code: the person confirms it's them first when the API asks.
import { useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";

import { api } from "@/api/client";
import { useConfirmed } from "@/components/ConfirmItsYou";
import { Screen } from "@/components/Screen";
import { AuthenticatorSetup } from "@/components/SignInParts";
import { Badge, Button, Card, ErrorBox, Loading, Note, useText, useToast } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";

function confirmRemove(yes: () => void) {
  const words = "Signing in will no longer ask for a code from the app, and your recovery codes stop working.";
  if (Platform.OS === "web") { if (globalThis.confirm?.(`Remove the authenticator app? ${words}`)) yes(); return; }
  Alert.alert("Remove the authenticator app?", words, [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: yes }]);
}

export default function Authenticator() {
  const text = useText();
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const { confirmed, sheet } = useConfirmed();
  const overview = useQuery({ queryKey: ["me", "signin"], queryFn: () => api.get("/api/v1/auth/me/signin") });
  const [setup, setSetup] = useState<{ uri: string; secret: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<void>, done?: string) => {
    setBusy(true); setError("");
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["me", "signin"] });
      if (done) toast(done);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const start = () => run(async () => {
    setAdding(true); setSetup(null); setCode("");
    try {
      const s = await confirmed(() => api.post("/api/v1/auth/me/totp", undefined));
      setSetup({ uri: s.uri, secret: s.secret });
    } catch (e) { setAdding(false); throw e; }
  });
  const verify = () => run(async () => {
    await api.post("/api/v1/auth/me/totp/verify", { code: code.trim() });
    setAdding(false); setSetup(null); setCode("");
  }, "Two-step sign-in is on");
  const newCodes = () => run(async () => {
    setCodes((await confirmed(() => api.post("/api/v1/auth/me/recovery-codes", undefined))).codes);
  });
  const remove = () => run(async () => {
    await confirmed(() => api.del("/api/v1/auth/me/totp"));
    setCodes(null);
  }, "The authenticator app is removed");

  const o = overview.data;
  return (
    <Screen title="Authenticator app" refreshing={overview.isRefetching} onRefresh={() => overview.refetch()}>
      {overview.isPending ? <Loading /> : overview.error || !o ? <ErrorBox message={overview.error?.message ?? "Could not be read."} onRetry={() => overview.refetch()} /> : (
        <View style={{ paddingHorizontal: gutter, gap: 12 }}>
          {error ? <ErrorBox message={error} /> : null}
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={[text.h2, { flex: 1 }]}>Authenticator app</Text>
              <Badge tone={o.totp ? "ok" : "neutral"} label={o.totp ? "On" : "Off"} />
            </View>
            <Text style={text.muted}>{o.totp
              ? "Signing in asks for a code from your authenticator app as a second step."
              : "A second step at sign-in: a code from an app such as Google Authenticator, Microsoft Authenticator or 1Password."}</Text>
          </Card>

          {!o.totp && !adding ? <Button kind="primary" icon="shield" label="Set up an authenticator app" busy={busy} onPress={start} testID="totp-start" /> : null}
          {!o.totp && adding ? (
            <Card style={{ gap: 4 }}>
              <AuthenticatorSetup intro="Add danitex to an authenticator app, then type the code it shows."
                setup={setup} code={code} onCode={setCode} busy={busy} onConfirm={verify} />
              <Button label="Cancel" disabled={busy} onPress={() => { setAdding(false); setSetup(null); }} />
            </Card>
          ) : null}

          {o.totp ? (
            <>
              <Button icon="refresh" label={o.recovery_codes ? "Make new recovery codes" : "Make recovery codes"} busy={busy} onPress={newCodes} testID="totp-codes" />
              {codes ? (
                <Card style={{ gap: 10 }} testID="recovery-codes">
                  <Note tone="warn" text="Keep these somewhere safe. Each one signs you in once if you lose the app. They are shown only now; older ones no longer work." />
                  <View style={st.codes}>{codes.map((c) => <Text key={c} selectable style={st.code}>{c}</Text>)}</View>
                  <Button icon="copy" label="Copy them" onPress={() => Clipboard.setStringAsync(codes.join("\n")).then(() => toast("Copied"))} />
                  <Button kind="primary" icon="check" label="I've kept them" onPress={() => setCodes(null)} />
                </Card>
              ) : null}
              {o.two_step_forced ? <Note text="danitex asks everyone for a second step, so the app stays on." />
                : <Button kind="danger" icon="trash" label="Remove the authenticator app" disabled={busy} onPress={() => confirmRemove(remove)} testID="totp-remove" />}
            </>
          ) : null}
        </View>
      )}
      {sheet}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  codes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  code: { width: "47%", paddingVertical: 8, textAlign: "center", fontSize: 16, fontVariant: ["tabular-nums"], letterSpacing: 1, color: colors.text, backgroundColor: colors.well, borderRadius: 8 },
}));
