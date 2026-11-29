// "Confirm it's you", before a security change in either app (docs/signin.md,
// "Confirming it's you in the apps"; the rules in features/shared/recheck.ts).
//
// A screen wraps each change in `confirmed(...)`. The change is sent as it
// is; when the API answers "reauth" this sheet opens, the person confirms
// with their passkey, their password, or a code to their email or phone
// (whichever the API says they have), the API hands this phone's sign-in an
// access token that is recent for a few minutes (adoptRecentAccess), and
// the change is sent again. Closing the sheet changes nothing.
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";

import { adoptRecentAccess, api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Field, Message } from "@/components/SignInParts";
import { Button, Loading, useText } from "@/components/ui";
import { askPasskey, passkeysSupported } from "@/lib/passkey";
import { isCodeWay, offeredNow, sentWords, type CodeWay } from "@/lib/signin";
import { gutter, makeStyles } from "@/lib/theme";
import { codesGoTo, isReauth, recheckChoices, recheckWords, type RecheckWay } from "@/features/shared/recheck";

/** Thrown when the person closes the sheet instead of confirming. */
export class NotConfirmed extends Error {
  constructor() { super("Nothing was changed: you didn't confirm it's you."); }
}

/** `confirmed(change)` sends the change, asking the person to confirm it's
 * them first when the API wants that; `sheet` is rendered by the screen. */
export function useConfirmed(): { confirmed: <T>(change: () => Promise<T>) => Promise<T>; sheet: ReactNode } {
  const [asking, setAsking] = useState<((ok: boolean) => void) | null>(null);
  const confirmed = useCallback(async <T,>(change: () => Promise<T>): Promise<T> => {
    try {
      return await change();
    } catch (e) {
      if (!isReauth(e)) throw e;
      const ok = await new Promise<boolean>((resolve) => setAsking(() => resolve));
      setAsking(null);
      if (!ok) throw new NotConfirmed();
      return change();
    }
  }, []);
  const sheet = asking ? <ConfirmItsYou onDone={asking} /> : null;
  return { confirmed, sheet };
}

type Stage = { way: null } | { way: "password" } | { way: CodeWay; sentTo: string };

export function ConfirmItsYou({ onDone }: { onDone: (ok: boolean) => void }) {
  const st = useSt();
  const text = useText();
  const ways = useQuery({ queryKey: ["me", "recheck"], queryFn: () => api.get("/api/v1/auth/me/recheck"), gcTime: 0 });
  const choices = recheckChoices(ways.data?.ways ?? [], passkeysSupported());
  const to = { email: ways.data?.email, phone: ways.data?.phone };
  const [stage, setStage] = useState<Stage>({ way: null });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const finish = async (answer: { way: RecheckWay; code?: string; password?: string; credential?: unknown }) => {
    const r = await api.post("/api/v1/auth/me/recheck/finish", answer as never);
    adoptRecentAccess(r.access_token);
    onDone(true);
  };
  // The password is checked when it is typed: nothing to send first.
  const confirmPassword = () => run(async () => {
    await api.post("/api/v1/auth/me/recheck", { way: "password" });
    await finish({ way: "password", password });
  });
  const start = (way: RecheckWay) => run(async () => {
    if (way === "password") { setStage({ way }); return; }
    const c = await api.post("/api/v1/auth/me/recheck", { way });
    if (way === "passkey") {
      let credential: unknown;
      try { credential = await askPasskey(c.options); } catch { throw new Error("The passkey was not used. Try again, or confirm another way."); }
      await finish({ way, credential });
      return;
    }
    setCode("");
    // The way the code went, as the answer says.
    const went = isCodeWay(c.way) ? c.way : way;
    setStage({ way: went, sentTo: c.sent_to || "you" });
  });

  // With no passkey to use here and a password to type, the password box
  // is shown at once: nothing is sent, so nothing needs asking first.
  const shown: Stage = stage.way === null && choices[0] === "password" ? { way: "password" } : stage;
  // A second phone way only once a code went to the phone (offeredNow).
  const others = choices.filter((w) => w !== shown.way && offeredNow(w, shown.way, choices));
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={() => onDone(false)}>
      <SafeAreaView style={st.sheet} testID="confirm-its-you">
        <View style={st.head}>
          <Text style={text.h2}>Confirm it’s you</Text>
          <Pressable onPress={() => onDone(false)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}><Icon name="x" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          <Text style={text.muted}>For your safety, confirm it’s you before changing how you sign in. You stay signed in on this phone.</Text>
          {error ? <Message kind="error" text={error} /> : null}
          {ways.isPending ? <Loading /> : ways.error ? <Message kind="error" text={ways.error.message} /> : choices.length === 0 ? (
            <Message kind="error" text="There's no way to confirm it's you on this account here. Ask danitex support." />
          ) : (
            <>
              {shown.way === "password" ? (
                <View style={{ gap: 8 }}>
                  <Field label="Your password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
                    autoComplete="current-password" textContentType="password" autoFocus onSubmitEditing={confirmPassword} testID="recheck-password" />
                  <Button kind="primary" icon="check" label="Confirm" busy={busy} disabled={!password} onPress={confirmPassword} testID="recheck-confirm" />
                </View>
              ) : null}
              {stage.way !== null && stage.way !== "password" ? (
                <View style={{ gap: 8 }}>
                  <Text style={text.body}>{sentWords(stage.way, stage.sentTo)}</Text>
                  <Field label="The code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode"
                    autoComplete="one-time-code" maxLength={12} autoFocus onSubmitEditing={() => run(() => finish({ way: stage.way as CodeWay, code: code.trim() }))} testID="recheck-code" />
                  <Button kind="primary" icon="check" label="Confirm" busy={busy} disabled={!code.trim()} onPress={() => run(() => finish({ way: stage.way as CodeWay, code: code.trim() }))} />
                  <Button label="Send the code again" disabled={busy} onPress={() => start(stage.way as CodeWay)} />
                </View>
              ) : null}
              {others.length ? <Text style={[text.label, { marginTop: 8 }]}>{shown.way === null ? "Confirm with" : "Or confirm another way"}</Text> : null}
              {others.map((w) => (
                <Button key={w} icon={w === "passkey" ? "key" : w === "password" ? "lock" : w === "email_code" ? "mail" : "phone"}
                  label={recheckWords(w)} disabled={busy} onPress={() => start(w)} testID={`recheck-${w}`} />
              ))}
              {shown.way === null || shown.way === "password" ? (codesGoTo(others, to) ? <Text style={text.small}>{codesGoTo(others, to)}</Text> : null) : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const useSt = makeStyles((colors) => ({
  sheet: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: gutter, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  body: { padding: gutter, gap: 12 },
}));
