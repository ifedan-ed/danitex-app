// Your account, in both apps: who you are (with the danitex ID, which a
// new school links you by), any school asking to link the account, how you
// sign in, where you are signed in, your schools, children and records as a
// student (web/src/account/AccountPage.tsx), deleting the account, night
// reading (this phone's warm tint for studying late), and signing out.
// Every sign-in and security change is made here, never on the website
// (features/shared/account.ts says why); the screens behind each row ask
// the person to confirm it's them when the API wants that.
import { useState } from "react";
import { Alert, Platform, Pressable, Text, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, ErrorBox, Group, Loading, Note, Row, SectionTitle, useText, useToast } from "@/components/ui";
import { VARIANT } from "@/lib/config";
import { useSession } from "@/lib/session";
import { signOutWarning } from "@/lib/wipe";
import { gutter, makeStyles, palettes, useColors } from "@/lib/theme";
import { ownEmails, realEmail, securityLines, twoStepOn } from "@/features/shared/account";
import { MySchools, useMySchools } from "@/features/shared/MySchools";
import { TeacherOffer } from "@/features/shared/TeacherOffer";
import { NightReading } from "@/features/shared/NightReading";

export default function Account() {
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const qc = useQueryClient();
  const toast = useToast();
  const { signOut, demo } = useSession();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get("/api/v1/auth/me") });
  const overview = useQuery({ queryKey: ["me", "signin"], queryFn: () => api.get("/api/v1/auth/me/signin") });
  // The same query as MySchools below: the account's emails come with it.
  const schools = useMySchools();
  const [name, setName] = useState<string | null>(null);
  const saveName = useMutation({
    mutationFn: (n: string) => api.put("/api/v1/auth/me", { name: n }),
    onSuccess: () => { setName(null); qc.invalidateQueries({ queryKey: ["me"] }); toast("Name saved"); },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  // Signing out is asked about only when it would lose something: marks
  // typed with no signal that the school has not had (lib/wipe.ts).
  const leave = async () => {
    const lost = await signOutWarning();
    if (!lost || Platform.OS === "web") { signOut(); return; }
    Alert.alert("Sign out", lost, [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => { signOut(); } }]);
  };
  const o = overview.data;
  const emails = ownEmails(schools.data?.account.emails);
  const copyId = (id: string) => { Clipboard.setStringAsync(id).then(() => toast("Copied"), () => {}); };

  return (
    <Screen title="Account" refreshing={me.isRefetching} onRefresh={() => { me.refetch(); overview.refetch(); schools.refetch(); }}>
      {me.isPending ? <Loading /> : me.error || !me.data ? <ErrorBox message={me.error?.message ?? "Your account could not be read."} onRetry={() => me.refetch()} /> : (
        <Card style={{ marginHorizontal: gutter, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={st.avatar}><Text style={st.avatarText}>{(me.data.name || "?").charAt(0).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={text.h2}>{me.data.name}</Text>
              <Text style={text.muted}>{me.data.email.endsWith("@nomail.danitex.org") ? o?.phone || "" : me.data.email}</Text>
              {me.data.danitex_id ? (
                <Pressable onPress={() => copyId(me.data.danitex_id)} accessibilityRole="button" accessibilityLabel={`Copy your danitex ID ${me.data.danitex_id}`}
                  hitSlop={8} style={st.id} testID="account-copy-id">
                  <Text style={text.small}>{`danitex ID ${me.data.danitex_id}`}</Text>
                  <Icon name="copy" size={14} color={colors.subtle} />
                </Pressable>
              ) : null}
            </View>
          </View>
          {name === null ? (
            <Button small label="Change name" icon="edit" onPress={() => setName(me.data.name)} style={{ alignSelf: "flex-start" }} />
          ) : (
            <View style={{ gap: 8 }}>
              <TextInput value={name} onChangeText={setName} style={st.input} autoCapitalize="words" accessibilityLabel="Your name" autoFocus />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button small kind="primary" label="Save" busy={saveName.isPending} disabled={name.trim().length < 2} onPress={() => saveName.mutate(name.trim())} style={{ flex: 1 }} />
                <Button small label="Cancel" onPress={() => setName(null)} style={{ flex: 1 }} />
              </View>
            </View>
          )}
        </Card>
      )}

      {/* An invitation to be a danitex teacher, as the website's account
          page shows it; never on the demo's shared account. */}
      {!demo ? <TeacherOffer /> : null}
      <SectionTitle title="Sign-in & security" right={o ? <Badge tone={twoStepOn(o) ? "ok" : "warn"} label={twoStepOn(o) ? "Two-step on" : "Two-step off"} /> : null} />
      {overview.isPending ? <Loading /> : overview.error || !o ? <ErrorBox message={overview.error?.message ?? "Could not be read."} onRetry={() => overview.refetch()} /> : (
        <>
          <Group>
            {/* An account made with a number has a stand-in address: it adds a
                real one here. An email already on the account is changed by
                support, as on the website. */}
            {realEmail(o.email) ? <Row icon="mail" title={emails.length > 1 ? "Emails" : "Email"} onPress={() => router.push("/account/emails")} testID="account-emails"
              sub={`${o.email_verified ? o.email : `${o.email} (not confirmed)`}${emails.length > 1 ? ` and ${emails.length - 1} more` : ""}`} />
              : <Row icon="mail" title="Email" sub="Add an email to sign in with it too" onPress={() => router.push("/account/email")} testID="account-email" />}
            {o.phone || o.phone_codes ? <Row icon="phone" title="Phone number" sub={o.phone || "Add a number to sign in with a code"} onPress={() => router.push("/account/phone")} testID="account-phone" /> : null}
            {securityLines(o).map((l) => (
              <Row key={l.key} icon={l.key === "password" ? "key" : l.key === "passkeys" ? "lock" : "shield"} title={l.title} sub={l.value}
                onPress={() => router.push(l.path as never)} testID={`account-${l.key}`} />
            ))}
            <Row icon="monitor" title="Where you're signed in" sub="Phones and browsers" onPress={() => router.push("/account/devices")} />
            <Row icon="trash" title="Delete my account" sub="Your sign-in and your own data" onPress={() => router.push("/account/delete")} last testID="account-delete" />
          </Group>
          {twoStepOn(o) ? null : <Note style={{ margin: gutter }} text="Two-step sign-in is off. Add a passkey or an authenticator app to turn it on." />}
        </>
      )}
      {/* Schools asking to link the account, and its schools, children and
          records, as on the website's account page. */}
      <MySchools />
      {/* The forums are danitex Prep's (a school's address has none), so
          the people blocked in them are listed only there. */}
      {VARIANT === "prep" ? (
        <>
          <SectionTitle title="Forums and study groups" />
          <Group>
            <Row icon="ban" title="Blocked people" sub="People whose posts you have chosen not to see" onPress={() => router.push("/account/blocked")} last testID="account-blocked" />
          </Group>
        </>
      ) : null}
      {/* This phone's warm tint for studying late (lib/night.tsx). */}
      <NightReading />
      <View style={{ padding: gutter, marginTop: 8 }}>
        <Button kind="danger" icon="logout" label="Sign out" onPress={leave} testID="account-signout" />
      </View>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  id: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  avatarText: { color: colors.primary, fontSize: 22, fontWeight: "800" },
  // The field's near-white ground stays as it was in light; dark takes the
  // field ground.
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 48, fontSize: 16, color: colors.text,
    backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
}));
