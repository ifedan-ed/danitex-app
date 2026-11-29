// Signing in, natively, with danitex's own sign-in (docs/signin.md): the
// website's steps, by the same API (lib/signin.ts), with "app": true so the
// answer is an access token and a refresh token for this phone, kept until
// the person signs out (lib/session).
//
// One box first, Email or Phone (Phone only where codes can be sent to
// phones here: /auth/signin/config `phone`); then, for an address, the
// first way in the account has (a password, else a code, else a passkey),
// with the others offered under it; for a number, the one button of the
// server's first phone channel ("Send a code to my WhatsApp" while texts are
// hidden; with texts and WhatsApp both, the other is the code screen's "Get
// it … instead", as on the website), its password and passkey under it, or
// with nothing else to choose the code sent at once; a second step when the server says one is due; setting
// up an authenticator app there and then when one is required. "Forgot
// password?" emails a link that opens the website (or, for a number, sends a
// code by the phone channel and the new password is chosen here). An address with no account is
// told so, with "Create your account" where anybody may join (the platform,
// or a school that opened its sign-up). No browser sheet: nothing is shared
// with the phone's browser, so the next person on a shared phone starts from
// the first box like anyone else.
//
// danitex School signs in at the chosen school's own address; its crest and
// name are at the top, with Change school.
//
// On danitex's demo school there is no sign-in: the screen offers its
// made-up people instead ("Try the demo", lib/demo.ts and
// features/school/DemoSignIn), as the website's sign-in page does there.
import { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { CountryCode } from "libphonenumber-js/min";
import { Image } from "expo-image";

import { Logo } from "@/components/Logo";
import { PhoneField } from "@/components/PhoneField";
import { AuthenticatorSetup, Field, LinkText, Message, Panel, PrepLink, SignedOutPage, useSignInSt, Who } from "@/components/SignInParts";
import { Button, Segmented } from "@/components/ui";
import { DemoSignIn } from "@/features/school/DemoSignIn";
import { brandFrom, useBrand } from "@/lib/brand";
import { APP_NAME, TAGLINE, VARIANT } from "@/lib/config";
import { demoAt, type Demo } from "@/lib/demo";
import { keepKnownDevice, knownDevice } from "@/lib/knownDevice";
import { askPasskey, passkeysSupported } from "@/lib/passkey";
import { useSession } from "@/lib/session";
import {
  channelOf, deviceLabel, firstPhoneWords, isCodeWay, wentBy, firstWay, internationalNumber, otherWays, otherWayWords, joinPhoneChoices, phoneChoices, screenFor, sendsAtOnce, sentWords,
  signinConfig, signinPost, SignInError,
  type CodeWay, type SigninAnswer, type SigninConfig,
} from "@/lib/signin";
import { makeStyles } from "@/lib/theme";

type Step = "who" | "password" | "phone" | "code" | "second" | "setup" | "details" | "forgot" | "forgotSent" | "resetCode";

// The second step's choices by the API's names; a way the API does not
// list is never shown (it decides, e.g. whether WhatsApp is offered).
const SECOND: Record<string, string> = {
  totp: "Authenticator app", recovery_code: "Recovery code", email_code: "Emailed code", sms_code: "Text message",
  whatsapp_code: "WhatsApp",
};

export default function SignIn() {
  const { origin, school, setSignedIn, chooseSchool } = useSession();
  const brand = useBrand();
  const page = useSignInSt();
  const st = useSt();
  const [config, setConfig] = useState<SigninConfig | null>(null);
  const [reach, setReach] = useState<"loading" | "ok" | "unreachable">("loading");
  const [kind, setKind] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState<CountryCode>("NG");
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<Step>("who");
  const [joining, setJoining] = useState(false);
  const [flow, setFlow] = useState("");
  const [methods, setMethods] = useState<string[]>([]);
  const [method, setMethod] = useState("");
  // The way the last code went (email, WhatsApp, a text message…).
  const [channel, setChannel] = useState<CodeWay>("email_code");
  const [codeSent, setCodeSent] = useState(false);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ uri: string; secret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ reason: string; message: string } | null>(null);
  const [notice, setNotice] = useState("");

  // The address's sign-in settings, read when the screen opens (it starts
  // at "loading"); state changes only when the answer comes, never
  // synchronously inside the effect. Try again sets "loading" itself first.
  // danitex School also asks whether this address is the demo school
  // (null: it is not), before showing either the sign-in or the demo's
  // people, so the wrong one never flashes up first.
  const [demo, setDemo] = useState<Demo | null>(null);
  const readConfig = useCallback(() => {
    Promise.all([signinConfig(origin), VARIANT === "school" ? demoAt(origin) : null])
      .then(([c, d]) => { setConfig(c); setDemo(d); setReach("ok"); }).catch(() => setReach("unreachable"));
  }, [origin]);
  useEffect(() => { readConfig(); }, [readConfig]);
  const ask = () => { setReach("loading"); readConfig(); };

  const offered = (m: string) => !!config?.methods?.includes(m);
  const passkeyHere = offered("passkey") && passkeysSupported();
  const joinOpen = config?.join === "open";
  // An address with no account may make one where anybody may join, and at
  // a school whose staff added the person ("invited": the server checks the
  // address and answers join_closed otherwise), as the website offers it.
  // Only "open" left the school's own invited students and parents at
  // "There's no account with that email" with nowhere to go.
  const joinOnNoAccount = config?.join === "open" || config?.join === "invited";
  const device = deviceLabel(APP_NAME, Platform.OS);
  // What was typed, as the API takes it: an address, or a number in
  // international form (null while it is not a valid number).
  const who = kind === "email" ? email.trim() : internationalNumber(phone, country);
  const whoShown = kind === "email" ? email.trim() : (who ?? phone);

  const go = (s: Step) => { setError(null); setNotice(""); setCode(""); setStep(s); };
  const restart = () => { setFlow(""); setPassword(""); setJoining(false); go("who"); };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null); setNotice("");
    try {
      await fn();
    } catch (e) {
      const r = e instanceof SignInError ? { reason: e.reason, message: e.message } : { reason: "", message: (e as Error)?.message || "Sign-in failed. Try again." };
      if (r.reason === "flow_expired") setStep("who");
      setError(r);
    }
    setBusy(false);
  };

  const post = <T,>(path: string, body: unknown) => signinPost<T>(origin, path, body);
  // The first way a number with no account yet is sent a code: the
  // server's first phone channel (sign-up and Forgot password).
  const joinFirst = joinPhoneChoices(config)[0];

  const sentTo = (way: CodeWay) => sentWords(way, whoShown);

  const onAnswer = async (a: SigninAnswer) => {
    if (a.flow) setFlow(a.flow);
    const next = screenFor(a);
    switch (next.name) {
      case "done":
        // This phone is now a known device for the account: kept for the
        // next sign-in here (lib/knownDevice.ts).
        await keepKnownDevice(origin, a.known_device);
        await setSignedIn(next.tokens);
        return;
      case "code": go("code"); return;
      case "second": setMethods(next.methods); setMethod(next.methods[0] ?? ""); setCodeSent(false); go("second"); return;
      case "setup":
        go("setup");
        setSetup(await post<{ uri: string; secret: string }>("/auth/signin/totp/setup", { flow: a.flow || flow }));
        return;
      case "details": go("details"); return;
      case "choose": {
        setMethods(next.methods);
        // A number is offered its one way (the server's first channel)
        // before anything is sent, as on the website, its password and
        // passkey under it; with nothing else to choose, the code goes at
        // once.
        const phoneWays = kind === "phone" ? phoneChoices(next.methods) : [];
        if (phoneWays[0] && sendsAtOnce(next.methods, passkeyHere)) { await sendCode(phoneWays[0], a.flow || ""); return; }
        if (phoneWays.length > 0) { go("phone"); return; }
        const way = firstWay(next.methods, passkeyHere);
        if (way === "password") { go("password"); return; }
        if (way === "passkey") { await passkeyFor(a.flow || ""); return; }
        if (way) { await sendCode(way, a.flow || ""); return; }
        throw new SignInError(409, "This account has no way to sign in here yet. Ask your school office, or use Forgot password.", "no_method");
      }
    }
  };

  // `join` makes an account rather than signing in. It is passed, not read
  // from `joining`, because "Create your account" sets joining and starts
  // in the same tap, before the state has changed: read from state, that
  // tap asked to sign in again and was refused again. `phoneWay` is the way
  // a new account's number is sent its code (the button under the
  // number); without one, the first the address offers.
  const start = ({ join = joining, phoneWay }: { join?: boolean; phoneWay?: CodeWay } = {}) => run(async () => {
    if (!who) throw new SignInError(422, "That isn't a valid phone number. Check the country and the number.", "bad_phone");
    setPassword("");
    if (join) {
      const way: CodeWay | undefined = kind === "phone" ? (phoneWay ?? joinPhoneChoices(config)[0]) : "email_code";
      if (!way) throw new SignInError(503, "Codes by phone aren't available right now. Sign in with your email address instead.", "no_phone_codes");
      const a = await post<SigninAnswer>("/auth/signin/join", { email: who, app: true, device, known_device: await knownDevice(origin), ...(kind === "phone" ? { channel: channelOf(way) } : {}) });
      const went = wentBy(way, a.channel);
      setChannel(went);
      await onAnswer(a);
      setNotice(sentTo(went));
      return;
    }
    await onAnswer(await post<SigninAnswer>("/auth/signin/start", { email: who, app: true, device, known_device: await knownDevice(origin) }));
  });

  async function sendCode(ch: CodeWay, f = flow) {
    const a = ch === "email_code"
      ? await post<SigninAnswer>("/auth/signin/code/send", { flow: f })
      : await post<SigninAnswer>("/auth/signin/phone/send", { flow: f, channel: channelOf(ch) });
    // The screen names where the code went, as the answer says.
    const went = wentBy(ch, a.channel);
    const words = sentTo(went);
    setChannel(went);
    if (step === "second") { setCodeSent(true); setNotice(words); return; }
    await onAnswer(a);
    setNotice(words);
  }
  const resend = (ch: CodeWay) => run(() => sendCode(ch));

  async function passkeyFor(f: string) {
    const options = await post<unknown>("/auth/signin/passkey/begin", { flow: f });
    let credential: unknown;
    try {
      credential = await askPasskey(options);
    } catch {
      throw new SignInError(0, "The passkey was not used. Try again, or sign in another way.", "passkey_cancelled");
    }
    await onAnswer(await post<SigninAnswer>("/auth/signin/passkey/finish", { flow: f, credential }));
  }

  const withPassword = () => run(async () => onAnswer(await post<SigninAnswer>("/auth/signin/password", { flow, password })));
  const checkCode = () => run(async () => onAnswer(await post<SigninAnswer>("/auth/signin/code/check", { flow, code: code.trim() })));
  const second = () => run(async () => {
    const path = method === "totp" ? "/auth/signin/totp" : method === "recovery_code" ? "/auth/signin/recovery" : "/auth/signin/code/check";
    await onAnswer(await post<SigninAnswer>(path, { flow, code: code.trim() }));
  });
  const confirmSetup = () => run(async () => onAnswer(await post<SigninAnswer>("/auth/signin/totp", { flow, code: code.trim() })));
  const finishJoin = () => run(async () => {
    if (password && password !== repeat) throw new SignInError(422, "The two passwords don't match.", "mismatch");
    await onAnswer(await post<SigninAnswer>("/auth/signin/join/finish", { flow, name: name.trim(), password: password || undefined }));
  });
  const forgot = () => run(async () => {
    if (!who) throw new SignInError(422, "That isn't a valid phone number. Check the country and the number.", "bad_phone");
    // A number's reset code goes by the server's first channel, as a
    // sign-in code does (WhatsApp's template is a generic verification
    // code); the answer says where it went.
    const by = kind === "phone" ? joinPhoneChoices(config)[0] : undefined;
    const a = await post<{ status: string; flow?: string; channel?: string }>("/auth/signin/reset/send", { email: who, ...(by ? { channel: channelOf(by) } : {}) });
    if (a.status === "code_sent" && a.flow) { setFlow(a.flow); go("resetCode"); setNotice(sentTo(wentBy(by ?? "sms_code", a.channel))); return; }
    go("forgotSent");
  });
  const reset = () => run(async () => {
    if (password !== repeat) throw new SignInError(422, "The two passwords don't match.", "mismatch");
    await onAnswer(await post<SigninAnswer>("/auth/signin/reset", { flow, code: code.trim(), password, app: true, device, known_device: await knownDevice(origin) }));
  });

  const top = VARIANT === "school" && school ? (
    <>
      {/* The mark is the school's colour as chosen, in both schemes: its "d"
          is drawn white, which the lighter colour dark mode gives buttons
          would not carry. */}
      <SchoolCrest origin={origin} colour={brandFrom(school.primary_colour, "light").primary} />
      <Text style={page.h1}>{school.name}</Text>
      {/* The address and Change school on lines of their own: as one line
          "· Change school" wrapped on an iPhone, leaving the "·" at the end
          of the first line (walkthrough 2026-11-16). */}
      <Pressable onPress={() => chooseSchool(null)} accessibilityRole="button" accessibilityLabel={`Change school. Now ${school.address}`} hitSlop={8} testID="change-school">
        <Text style={page.tagline}>{school.address}</Text>
        <Text style={[page.tagline, { color: brand.primary, fontWeight: "600", marginTop: 2 }]}>Change school</Text>
      </Pressable>
    </>
  ) : (
    <>
      <Logo size={84} />
      <Text style={page.h1}>{APP_NAME}</Text>
      <Text style={page.tagline}>{TAGLINE}</Text>
    </>
  );

  const pwMin = config?.password_min_length ?? 6;

  return (
    <SignedOutPage top={top}>
      {reach === "loading" && <Text style={[page.lead, { marginTop: 24 }]}>One moment…</Text>}
      {reach === "unreachable" && (
        <View style={{ alignSelf: "stretch", marginTop: 24 }}>
          <Message kind="error" text="danitex could not be reached. Check your connection." />
          <Button kind="primary" label="Try again" onPress={ask} />
        </View>
      )}
      {reach === "ok" && demo && <DemoSignIn demo={demo} />}
      {reach === "ok" && config && !demo && (
        <Panel title={joining ? "Create your account" : step === "forgot" || step === "forgotSent" || step === "resetCode" ? "Choose a new password" : "Sign in"}>
          {error ? <Message kind="error" text={error.message} testID="signin-error" /> : null}
          {error?.reason === "no_account" && joinOnNoAccount && !joining ? (
            <LinkText label="Create your account" onPress={() => { setJoining(true); start({ join: true }); }} testID="signin-join-account" />
          ) : null}
          {error?.reason === "account_exists" ? (
            <LinkText label="Sign in instead" onPress={() => { setJoining(false); setError(null); }} />
          ) : null}
          {notice ? <Message kind="notice" text={notice} /> : null}

          {step === "who" && (
            <>
              {config.phone ? (
                <View style={{ marginBottom: 14 }}>
                  <Segmented value={kind} options={[["email", "Email"], ["phone", "Phone"]]} onChange={(v) => { setKind(v); setError(null); }} />
                </View>
              ) : null}
              {kind === "email" ? (
                <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
                  autoComplete="email" textContentType="username" onSubmitEditing={() => start()} returnKeyType="next" testID="signin-email" />
              ) : (
                <PhoneField country={country} onCountry={setCountry} value={phone} onChange={setPhone} onSubmit={() => start()} testID="signin-phone" />
              )}
              {joining && kind === "phone" && joinFirst ? (
                // A new account by number: the server's first channel, as on
                // the website's Create your account; a second on the code
                // screen where there is one.
                <Button kind="primary" icon={joinFirst === "whatsapp_code" ? "chat" : "phone"} label={firstPhoneWords[joinFirst]}
                  busy={busy} disabled={!phone.trim() || busy} onPress={() => start({ phoneWay: joinFirst })} style={page.full} testID={`signin-join-${joinFirst}`} />
              ) : (
                <Button kind="primary" label="Continue" busy={busy} disabled={kind === "email" ? !email.trim() : !phone.trim()} onPress={() => start()} style={page.full} testID="signin-continue" />
              )}
              {joinOpen && !joining ? <LinkText label={`New to danitex? Create an account`} onPress={() => { setJoining(true); setError(null); }} testID="signin-join" /> : null}
              {joining ? <LinkText label="I have an account. Sign in" onPress={() => { setJoining(false); setError(null); }} /> : null}
            </>
          )}

          {step === "password" && (
            <>
              <Who who={whoShown} onChange={restart} />
              <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
                autoComplete="current-password" textContentType="password" onSubmitEditing={withPassword} returnKeyType="go" autoFocus testID="signin-password" />
              <Button kind="primary" label="Sign in" icon="key" busy={busy} disabled={!password} onPress={withPassword} style={page.full} testID="signin-submit" />
              {/* A number goes back to "Text me a code"; an address is offered
                  its emailed code. */}
              {kind === "phone" && phoneChoices(methods).length > 0 ? (
                <LinkText label="Send me a code instead" onPress={() => go("phone")} disabled={busy} />
              ) : otherWays(methods, null).map((w) => (
                <LinkText key={w} label={otherWayWords(w)} onPress={() => resend(w)} disabled={busy} />
              ))}
              {passkeyHere && methods.includes("passkey") ? <LinkText label="Use a passkey instead" onPress={() => run(() => passkeyFor(flow))} disabled={busy} /> : null}
              <LinkText label="Forgot password?" onPress={() => go("forgot")} disabled={busy} />
            </>
          )}

          {step === "phone" && (
            <>
              <Who who={whoShown} onChange={restart} />
              <Text style={page.lead}>We&apos;ll send you a code to sign in.</Text>
              {phoneChoices(methods).map((w) => (
                <Button key={w} kind="primary" icon={w === "whatsapp_code" ? "chat" : "phone"} label={firstPhoneWords[w]}
                  busy={busy} disabled={busy} onPress={() => resend(w)} style={page.full} testID={`signin-${w}`} />
              ))}
              {methods.includes("password") ? <LinkText label="Use your password instead" onPress={() => go("password")} disabled={busy} /> : null}
              {passkeyHere && methods.includes("passkey") ? <LinkText label="Use a passkey instead" onPress={() => run(() => passkeyFor(flow))} disabled={busy} /> : null}
            </>
          )}

          {step === "code" && (
            <>
              <Who who={whoShown} onChange={restart} />
              <Field label={channel === "email_code" ? "Code from the email" : "Code from the message"} value={code} onChangeText={setCode}
                keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={12} autoFocus
                onSubmitEditing={checkCode} style={page.code} testID="signin-code" />
              <Button kind="primary" label={joining ? "Continue" : "Sign in"} busy={busy} disabled={!code.trim()} onPress={checkCode} style={page.full} testID="signin-code-submit" />
              <LinkText label="Send the code again" onPress={() => resend(channel)} disabled={busy} />
              {/* "Get it on WhatsApp instead" once a text went: a new account's
                  number by its address's settings, a sign-in's by its methods. */}
              {otherWays(joining ? (kind === "phone" ? joinPhoneChoices(config) : []) : methods, channel).map((w) => (
                <LinkText key={w} label={otherWayWords(w)} onPress={() => resend(w)} disabled={busy} />
              ))}
              {!joining && methods.includes("password") ? <LinkText label="Use your password instead" onPress={() => go("password")} disabled={busy} /> : null}
            </>
          )}

          {step === "second" && (
            <>
              <Text style={page.lead}>One more step: confirm it’s you.</Text>
              {methods.length > 1 && (
                <View style={st.choices}>
                  {methods.map((m) => (
                    <Pressable key={m} onPress={() => { setMethod(m); setCode(""); setCodeSent(false); setError(null); setNotice(""); }}
                      style={[st.choice, m === method && { borderColor: brand.primary, backgroundColor: brand.soft }]}
                      accessibilityRole="tab" accessibilityState={{ selected: m === method }}>
                      <Text style={[st.choiceText, m === method && { color: brand.primary }]}>{SECOND[m] ?? m}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {isCodeWay(method) && !codeSent ? (
                <Button kind="primary" label={method === "email_code" ? "Email me a code" : method === "sms_code" ? "Text me a code" : `Send a code on ${SECOND[method]}`}
                  busy={busy} onPress={() => resend(method)} style={page.full} />
              ) : (
                <>
                  <Field label={method === "totp" ? "Code from your authenticator app" : method === "recovery_code" ? "One of your recovery codes" : "The code we sent"}
                    value={code} onChangeText={setCode} keyboardType={method === "recovery_code" ? "default" : "number-pad"} autoCapitalize="none"
                    textContentType="oneTimeCode" maxLength={20} autoFocus onSubmitEditing={second} style={page.code} testID="signin-second" />
                  <Button kind="primary" label="Confirm" busy={busy} disabled={!code.trim()} onPress={second} style={page.full} />
                </>
              )}
            </>
          )}

          {step === "setup" && (
            <AuthenticatorSetup intro="Your account needs two-step sign-in. Add danitex to an authenticator app on this phone, then type the code it shows."
              setup={setup} code={code} onCode={setCode} busy={busy} onConfirm={confirmSetup} />
          )}

          {step === "details" && (
            <>
              <Text style={page.lead}>Nearly there. What should we call you?</Text>
              <Field label="Your full name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" testID="join-name" />
              <Field label="Password (optional)" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
              {password ? <Field label="Repeat password" value={repeat} onChangeText={setRepeat} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" /> : null}
              <Text style={[page.lead, { textAlign: "left", fontSize: 13.5 }]}>{`At least ${pwMin} characters. Or leave it empty and sign in with a code each time.`}</Text>
              <Button kind="primary" label="Create my account" busy={busy} disabled={!name.trim() || (!!password && password.length < pwMin)} onPress={finishJoin} style={page.full} testID="join-finish" />
            </>
          )}

          {step === "forgot" && (
            <>
              <Text style={page.lead}>{kind === "email"
                ? "We'll email you a link to choose a new password. It opens the danitex website; then sign in here with the new password."
                : joinFirst === "whatsapp_code" ? "We'll send a code to your WhatsApp, then you choose a new password here."
                  : "We'll text you a code, then you choose a new password here."}</Text>
              {kind === "email" ? (
                <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
              ) : (
                <PhoneField country={country} onCountry={setCountry} value={phone} onChange={setPhone} />
              )}
              <Button kind="primary" label={kind === "email" || !joinFirst ? "Email me a link" : firstPhoneWords[joinFirst]} busy={busy} disabled={kind === "email" ? !email.trim() : !phone.trim()} onPress={forgot} style={page.full} />
              <LinkText label="Back to sign in" onPress={restart} />
            </>
          )}
          {step === "forgotSent" && (
            <>
              <Text style={page.lead}>{`If ${whoShown} has a danitex account, a link to choose a new password is on its way.`}</Text>
              <Button kind="primary" label="Back to sign in" onPress={restart} style={page.full} />
            </>
          )}
          {step === "resetCode" && (
            <>
              <Field label="Code from the message" value={code} onChangeText={setCode} autoCapitalize="characters" maxLength={12} style={page.code} textContentType="oneTimeCode" />
              <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
              <Field label="Repeat password" value={repeat} onChangeText={setRepeat} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
              <Button kind="primary" label="Save and sign in" busy={busy} disabled={!code.trim() || password.length < pwMin} onPress={reset} style={page.full} />
              <LinkText label="Back to sign in" onPress={restart} />
            </>
          )}
        </Panel>
      )}
      {VARIANT === "prep" ? <Text style={st.foot}>A school’s students, parents and staff use danitex School.</Text> : <PrepLink />}
    </SignedOutPage>
  );
}

/** The school's crest from its branding (GET /api/v1/school, logo_key), or
 * its colour's plain square with the school mark while there is none. */
function SchoolCrest({ origin, colour }: { origin: string; colour: string }) {
  const st = useSt();
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`${origin}/api/v1/school`, { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { branding?: { logo_key?: string } } | null) => {
        if (live && d?.branding?.logo_key) setLogo(`${origin}/api/v1/school/branding/images/${encodeURIComponent(d.branding.logo_key)}`);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [origin]);
  if (logo) return <Image source={{ uri: logo }} style={st.crest} contentFit="contain" accessibilityLabel="School crest" />;
  return <Logo size={84} colour={colour} />;
}

const useSt = makeStyles((colors) => ({
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center", marginBottom: 12 },
  choice: { paddingHorizontal: 12, height: 36, borderRadius: 999, borderWidth: 1, borderColor: colors.border, justifyContent: "center" },
  choiceText: { color: colors.muted, fontWeight: "600", fontSize: 14 },
  // A crest is a picture: on white in both schemes, as it was drawn for.
  crest: { width: 92, height: 92, borderRadius: 20, backgroundColor: colors.paper },
  foot: { color: colors.subtle, fontSize: 13.5, marginTop: 22, textAlign: "center" },
}));
