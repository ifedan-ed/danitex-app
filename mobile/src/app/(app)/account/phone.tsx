// The phone number (docs/signin.md, "A phone and an email on one account"):
// added, or changed for another, by typing it and then the code sent to it
// by the server's first phone channel (WhatsApp while texts are hidden;
// with both, the other on the code screen), as on the website; removed when the account has a confirmed email to sign in
// with instead (the API says only_way_in otherwise). Adding and removing
// want a recent sign-in: the person confirms it's them first when the API
// asks.
import { useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import type { CountryCode } from "libphonenumber-js/min";

import { api, currentOrigin } from "@/api/client";
import { useConfirmed } from "@/components/ConfirmItsYou";
import { PhoneField } from "@/components/PhoneField";
import { Screen } from "@/components/Screen";
import { Field } from "@/components/SignInParts";
import { Button, Card, ErrorBox, Loading, Note, useText, useToast } from "@/components/ui";
import {
  channelOf, firstPhoneWords, internationalNumber, joinPhoneChoices, otherWays, otherWayWords, sentWords, signinConfig, wentBy, type PhoneWay,
} from "@/lib/signin";
import { gutter } from "@/lib/theme";

function confirmRemove(phone: string, yes: () => void) {
  const words = "Codes sent to it will no longer sign you in. You sign in with your email instead.";
  if (Platform.OS === "web") { if (globalThis.confirm?.(`Remove ${phone}? ${words}`)) yes(); return; }
  Alert.alert(`Remove ${phone}?`, words, [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: yes }]);
}

type Stage = { name: "show" } | { name: "number" } | { name: "code"; number: string; way: PhoneWay };

export default function Phone() {
  const text = useText();
  const qc = useQueryClient();
  const toast = useToast();
  const { confirmed, sheet } = useConfirmed();
  const overview = useQuery({ queryKey: ["me", "signin"], queryFn: () => api.get("/api/v1/auth/me/signin") });
  const config = useQuery({ queryKey: ["signin-config", currentOrigin()], queryFn: () => signinConfig(currentOrigin()) });
  const ways = joinPhoneChoices(config.data);
  const first = ways[0];
  // " by WhatsApp", " by text message or WhatsApp": the ways that run here.
  const by = ways.length ? ` by ${ways.map((w) => (w === "whatsapp_code" ? "WhatsApp" : "text message")).join(" or ")}` : "";
  const [stage, setStage] = useState<Stage>({ name: "show" });
  const [country, setCountry] = useState<CountryCode>("NG");
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const send = (number: string, way: PhoneWay) => run(async () => {
    const r = await confirmed(() => api.post("/api/v1/auth/me/phone", { phone: number, channel: channelOf(way) as "sms" | "whatsapp" }));
    // The server's word on where it went wins (a channel it doesn't run
    // goes by its default).
    const went = wentBy(way, r.channel) as PhoneWay;
    setCode("");
    setStage({ name: "code", number, way: went });
  });
  const sendTyped = (way: PhoneWay) => {
    const number = internationalNumber(typed, country);
    if (!number) { setError("That isn't a phone number we can send a code to. Check it, or type it with + and the country code."); return; }
    send(number, way);
  };
  const verify = () => run(async () => {
    await api.post("/api/v1/auth/me/phone/verify", { code: code.trim() });
    await qc.invalidateQueries({ queryKey: ["me"] });
    toast("Your phone number is saved. Codes sent to it now sign you in.");
    router.back();
  });
  const remove = () => run(async () => {
    await confirmed(() => api.del("/api/v1/auth/me/phone"));
    await qc.invalidateQueries({ queryKey: ["me"] });
    toast("Your phone number is removed");
    router.back();
  });

  const o = overview.data;
  return (
    <Screen title="Phone number">
      {overview.isPending || config.isPending ? <Loading /> : overview.error || !o ? <ErrorBox message={overview.error?.message ?? "Could not be read."} onRetry={() => overview.refetch()} /> : (
        <View style={{ paddingHorizontal: gutter, gap: 12 }}>
          {error ? <ErrorBox message={error} /> : null}
          {stage.name === "show" ? (
            <>
              <Card style={{ gap: 6 }}>
                <Text style={text.h2}>{o.phone || "No number yet"}</Text>
                <Text style={text.muted}>{o.phone
                  ? `A code sent to it${by} signs you in.`
                  : `Add your number to sign in with a code sent${by}.`}</Text>
              </Card>
              {o.phone_codes ? <Button kind="primary" icon="phone" label={o.phone ? "Change number" : "Add a number"} onPress={() => setStage({ name: "number" })} testID="phone-add" />
                : <Note tone="warn" text="Codes by phone aren't available here just now." />}
              {o.phone ? (o.has_mailbox
                ? <Button kind="danger" icon="trash" label="Remove the number" disabled={busy} onPress={() => confirmRemove(o.phone, remove)} testID="phone-remove" />
                : <Note text="Your number is how you sign in. To remove it, add an email first." />) : null}
            </>
          ) : null}
          {stage.name === "number" ? (
            <Card style={{ gap: 8 }}>
              <PhoneField country={country} onCountry={setCountry} value={typed} onChange={setTyped} onSubmit={() => first && sendTyped(first)} testID="phone-number" />
              {/* The server's first channel; a second, where there is one, on the code screen. */}
              {first ? (
                <Button kind="primary" icon="chat" label={firstPhoneWords[first]}
                  busy={busy} disabled={busy || !typed.trim()} onPress={() => sendTyped(first)} testID={`phone-send-${first}`} />
              ) : null}
              <Button label="Cancel" disabled={busy} onPress={() => setStage({ name: "show" })} />
            </Card>
          ) : null}
          {stage.name === "code" ? (
            <Card style={{ gap: 8 }}>
              <Text style={text.body}>{sentWords(stage.way, stage.number)}</Text>
              <Field label="The code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode"
                autoComplete="one-time-code" maxLength={12} autoFocus onSubmitEditing={verify} testID="phone-code" />
              <Button kind="primary" icon="check" label="Confirm number" busy={busy} disabled={!code.trim()} onPress={verify} />
              <Button label="Send the code again" disabled={busy} onPress={() => send(stage.number, stage.way)} />
              {(otherWays(ways, stage.way) as PhoneWay[]).map((w) => (
                <Button key={w} label={otherWayWords(w)} disabled={busy} onPress={() => send(stage.number, w)} />
              ))}
              <Button label="Use another number" disabled={busy} onPress={() => setStage({ name: "number" })} />
            </Card>
          ) : null}
        </View>
      )}
      {sheet}
    </Screen>
  );
}
