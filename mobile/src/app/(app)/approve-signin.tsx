// Signing a computer in with this phone (docs/signin.md, "Signing in with a
// QR code"), as WhatsApp Web does: the computer's sign-in page shows a QR
// code; the phone, signed in here, scans it with this screen's camera, and
// the computer is signed in at once (the owner, 2026-11-15: "qr code sign in
// is for convenience"), with nothing to compare or confirm (/scan). Only a
// code for this same address is read (lib/signin qrIdFrom): a code for
// another school, or anything else, is not a sign-in for this account here.
//
// A code that arrives as a link (the phone's own camera app read it, or it
// was tapped in a message: lib/links.ts sends /qr/<id> on this address here
// with ?qr=) never signs anything in by being opened (security review
// 2026-11-16, item 1): anyone can make a code, so a link sent by WhatsApp
// would otherwise sign the sender's computer in. The screen shows the
// computer that asked (/details) and approves only on the tap of "Sign in
// this computer" (/approve with confirmed, which the API requires).
//
// danitex's design has no typed code to fall back on, so a camera that is
// refused is said plainly, with the way to turn it on.
import { useEffect, useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";

import { api, ApiError, currentOrigin } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, Card, ErrorBox, Loading, Note, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { qrIdFrom } from "@/lib/signin";
import { gutter, makeStyles, useColors } from "@/lib/theme";

/** The computer behind a linked code (POST /auth/signin/qr/details). */
type QrDetails = { device: string; created_at: string; same_network: boolean; place: string };

type Step =
  | { name: "scan" }
  // A linked code: being read, then shown for the tap.
  | { name: "reading" }
  | { name: "confirm"; qr: string; details: QrDetails }
  | { name: "done" };

// "19:02", in the phone's own clock.
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

// A code's id as the API takes it (20 to 100 URL-safe characters).
const VALID_ID = /^[A-Za-z0-9_-]{20,100}$/;
const BAD_CODE = "This sign-in code isn't valid or has expired.";

// A refused details read in plain words: the API's own sentence for a code
// it knows (expired, used, another place); for a malformed id (422) the
// validator's words ("expected length >= 20") mean nothing to a person.
const qrMessage = (e: unknown) => (e instanceof ApiError && e.status === 422 ? BAD_CODE : (e as Error).message);

export default function ApproveSignIn() {
  const b = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const [perm, ask] = useCameraPermissions();
  // The code a link brought: read for the tap, never approved by opening.
  const linked = String(useLocalSearchParams<{ qr?: string }>().qr ?? "");
  const [step, setStep] = useState<Step>(VALID_ID.test(linked) ? { name: "reading" } : { name: "scan" });
  // A link with a broken code says so at once and is never sent.
  const [error, setError] = useState(linked && !VALID_ID.test(linked) ? BAD_CODE : "");
  const [busy, setBusy] = useState(false);

  // The code the API last refused (expired, used, for another place). The
  // camera reads whatever is in front of it several times a second, and a
  // refused code is still there: without this it was asked about again on
  // every reading, for as long as the phone was pointed at it. A new code
  // on the computer is a different reading and is asked about at once.
  const refused = useRef("");
  // One scan at a time, held in a ref: the camera calls back several times
  // before React re-renders with busy set, and a second call for the same
  // code was refused as "answered already" under "The computer is signed
  // in" (the owner, 2026-11-21).
  const sending = useRef(false);
  const scanned = async (data: string) => {
    if (sending.current || busy || step.name !== "scan" || data === refused.current) return;
    const qr = qrIdFrom(data, currentOrigin());
    if (!qr) { setError(`That code is not a danitex sign-in for ${currentOrigin().replace(/^https?:\/\//, "")}.`); return; }
    // The scan is the approval: the computer signs in on its next poll.
    sending.current = true;
    setBusy(true); setError("");
    try {
      await api.post("/api/v1/auth/signin/qr/scan", { qr });
      setStep({ name: "done" });
    } catch (e) { refused.current = data; setError(qrMessage(e)); }
    setBusy(false);
    sending.current = false;
  };

  // A linked code: what the computer is, once, when the screen opens.
  useEffect(() => {
    if (!VALID_ID.test(linked)) return;
    let live = true;
    api.post("/api/v1/auth/signin/qr/details", { qr: linked }).then(
      (details) => { if (live) setStep({ name: "confirm", qr: linked, details }); },
      (e: unknown) => { if (live) { setError(qrMessage(e)); setStep({ name: "scan" }); } },
    );
    return () => { live = false; };
  }, [linked]);

  // The tap: the only place confirmed is sent from.
  const confirm = async (qr: string) => {
    setBusy(true); setError("");
    try {
      await api.post("/api/v1/auth/signin/qr/approve", { qr, confirmed: true });
      setStep({ name: "done" });
    } catch (e) { setError(qrMessage(e)); }
    setBusy(false);
  };
  const cancel = () => { if (router.canGoBack()) router.back(); else router.replace("/"); };

  return (
    <Screen title="Sign in on a computer">
      <View style={{ paddingHorizontal: gutter, gap: 14 }}>
        {error ? <ErrorBox message={error} /> : null}
        {step.name === "reading" ? <Loading /> : null}
        {step.name === "confirm" ? (
          <Card style={{ gap: 14 }} testID="qr-confirm">
            <Text style={text.h2}>Sign in this computer?</Text>
            <View style={st.computer}>
              <Icon name="monitor" size={28} color={b.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[text.body, { fontWeight: "700" }]}>{step.details.device}</Text>
                <Text style={text.small}>{`Asked at ${clock(step.details.created_at)} · ${step.details.same_network ? "On this network" : "On another network"}`}</Text>
              </View>
            </View>
            <Note tone="warn" text="Only if you are at this computer and asked for the code yourself." />
            <Button kind="primary" label="Sign in this computer" busy={busy} disabled={busy} onPress={() => confirm(step.qr)} testID="qr-confirm-yes" />
            <Button label="Cancel" disabled={busy} onPress={cancel} testID="qr-confirm-cancel" />
          </Card>
        ) : null}
        {step.name === "scan" ? (
          !perm ? <Loading /> : !perm.granted ? (
            <Card style={{ gap: 10 }}>
              <Text style={text.h2}>Use the camera</Text>
              <Text style={text.muted}>To sign in a computer, scan the QR code on its danitex sign-in page. The camera is only used while this screen is open.</Text>
              {perm.canAskAgain
                ? <Button kind="primary" icon="camera" label="Allow the camera" onPress={() => ask()} />
                : <><Note tone="warn" text="The camera is off for danitex. Turn it on in the phone's Settings, then come back here." /><Button icon="gear" label="Open Settings" onPress={() => Linking.openSettings()} /></>}
            </Card>
          ) : (
            <>
              <Text style={text.muted}>On the computer, open danitex’s sign-in page and choose Sign in with a QR code. Point the camera at the code.</Text>
              <View style={st.camera}>
                <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                  onBarcodeScanned={busy ? undefined : (r) => scanned(r.data)} />
                <View style={[st.frame, { borderColor: b.primary }]} pointerEvents="none" />
              </View>
            </>
          )
        ) : null}
        {step.name === "done" ? (
          <Card style={{ gap: 10, alignItems: "center" }}>
            <Icon name="tickFill" size={40} color={colors.ok} />
            <Text style={text.h2}>The computer is signed in</Text>
            <Text style={[text.muted, { textAlign: "center" }]}>{"You'll get an email about this sign-in too. Sign out on the computer when you finish."}</Text>
            <Button label="Scan another" onPress={() => { refused.current = ""; setError(""); setStep({ name: "scan" }); }} />
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  // The viewfinder is black before the camera's picture arrives, in both
  // schemes, as a camera is.
  camera: { width: "100%", aspectRatio: 1, borderRadius: 18, overflow: "hidden", backgroundColor: "#000" },
  frame: { position: "absolute", top: "18%", left: "18%", right: "18%", bottom: "18%", borderWidth: 3, borderRadius: 18 },
  computer: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
}));
