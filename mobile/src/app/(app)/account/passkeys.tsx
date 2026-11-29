// Passkeys (docs/signin.md, "Passkeys in the phone apps"): the account's
// passkeys, a new one made with this phone's own passkey sheet
// (react-native-passkey, lib/passkey.ts) for danitex.org, and any one
// removed. Adding and removing want a recent sign-in: the person confirms
// it's them first when the API asks. On a school's own domain the API
// says passkeys are not offered (passkeys_here false), and the screen says
// so rather than offer a button it would refuse.
import { useState } from "react";
import { Alert, Platform, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Device from "expo-device";

import { api } from "@/api/client";
import { useConfirmed } from "@/components/ConfirmItsYou";
import { Screen } from "@/components/Screen";
import { Button, Empty, ErrorBox, Group, Loading, Note, Row, useToast } from "@/components/ui";
import { makePasskey, passkeysSupported } from "@/lib/passkey";
import { gutter } from "@/lib/theme";

/** A yes/no before removing; the web build has no Alert. */
function confirm(title: string, yes: () => void) {
  if (Platform.OS === "web") { if (globalThis.confirm?.(title)) yes(); return; }
  Alert.alert(title, "You won't be able to sign in with it any more.", [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: yes }]);
}

/** The new passkey's name in the list: the phone it lives on. */
function passkeyName(): string {
  return Device.modelName || (Platform.OS === "ios" ? "iPhone" : "Android phone");
}

export default function Passkeys() {
  const qc = useQueryClient();
  const toast = useToast();
  const { confirmed, sheet } = useConfirmed();
  const overview = useQuery({ queryKey: ["me", "signin"], queryFn: () => api.get("/api/v1/auth/me/signin") });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true); setError("");
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["me", "signin"] });
      toast(done);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const add = () => run(async () => {
    const start = await confirmed(() => api.post("/api/v1/auth/me/passkeys", undefined));
    let credential: unknown;
    try { credential = await makePasskey(start.options); } catch { throw new Error("The passkey was not made. Try again."); }
    await api.post("/api/v1/auth/me/passkeys/{id}", { credential, name: passkeyName() }, { params: { id: start.id } });
  }, "Your passkey is added");
  const remove = (id: string) => run(async () => {
    await confirmed(() => api.del("/api/v1/auth/me/passkeys/{id}", { params: { id } }));
  }, "The passkey is removed");

  const o = overview.data;
  const list = o?.passkeys ?? [];
  const here = passkeysSupported();
  return (
    <Screen title="Passkeys" refreshing={overview.isRefetching} onRefresh={() => overview.refetch()}>
      {overview.isPending ? <Loading /> : overview.error || !o ? <ErrorBox message={overview.error?.message ?? "Could not be read."} onRetry={() => overview.refetch()} /> : (
        <View style={{ gap: 12 }}>
          {error ? <View style={{ paddingHorizontal: gutter }}><ErrorBox message={error} /></View> : null}
          <Note style={{ marginHorizontal: gutter }} text="Sign in with your face, fingerprint or phone's PIN: no password, and two steps in one." />
          {list.length === 0 ? <Empty icon="key" title="No passkeys yet" text="Add one and sign in with this phone's lock." /> : (
            <Group>
              {list.map((p, i) => (
                <Row key={p.id} icon="key" title={p.name || "Passkey"} last={i === list.length - 1}
                  right={<Button small kind="danger" label="Remove" disabled={busy} onPress={() => confirm(`Remove ${p.name || "this passkey"}?`, () => remove(p.id))} testID={`passkey-remove-${p.id}`} />} />
              ))}
            </Group>
          )}
          <View style={{ paddingHorizontal: gutter }}>
            {!o.passkeys_here ? <Note tone="warn" text="Passkeys work on danitex's own addresses, not on this school's own domain." />
              : here ? <Button kind="primary" icon="plus" label="Add a passkey" busy={busy} onPress={add} testID="passkey-add" />
              : <Note tone="warn" text="This phone can't make a passkey. Phones from the last few years can: update this one, or add the passkey on another." />}
          </View>
        </View>
      )}
      {sheet}
    </Screen>
  );
}
