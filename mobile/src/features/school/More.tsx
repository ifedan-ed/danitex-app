// danitex School's More: which view the person is in, when they hold more
// than one (ViewSwitcher.tsx), the view's other daily screens, then the
// account, signing a computer in, the Inbox, changing school and
// signing out. The school's Mail is among the school's rows for whoever the
// API lets into the mailbox (Mail.tsx, MailRow). Everything else about
// running a school stays on the website.
// A demo session ("Try the demo") has no account of its own: the made-up
// person's is shared by every visitor and the API lets nobody change it or
// sign a computer in with it, so those rows are left out and Sign out is
// Exit demo.
import { router } from "expo-router";
import { Alert, Linking, Platform } from "react-native";

import { Screen } from "@/components/Screen";
import { Group, Row, SectionTitle } from "@/components/ui";
import { currentOrigin } from "@/api/client";
import { useBoarding } from "@/lib/boarding";
import { useSchoolRoles } from "@/lib/roles";
import { useSession } from "@/lib/session";
import { signOutWarning } from "@/lib/wipe";
import { websiteSub } from "./dashboard";
import { MailRow } from "./Mail";
import { openTile, useTiles } from "./tiles";
import { ViewRows } from "./ViewSwitcher";

export function SchoolMore() {
  const roles = useSchoolRoles();
  const boarding = useBoarding();
  const { school, demo, signOut, chooseSchool } = useSession();
  // The view's tiles but Scores, Results and Notices, which are tabs.
  const tiles = useTiles(roles).filter((t) => !["scores", "results", "notices"].includes(t.key));
  const confirm = (title: string, msg: string, go: () => void) => {
    if (Platform.OS === "web") { go(); return; }
    Alert.alert(title, msg, [{ text: "Cancel", style: "cancel" }, { text: title, style: "destructive", onPress: go }]);
  };
  return (
    <Screen title="More" back={false}>
      <ViewRows />
      {tiles.length ? (
        <>
          <SectionTitle title={school?.name ?? "School"} />
          <Group>
            <MailRow />
            {tiles.map((t, i) => <Row key={t.key} icon={t.icon} title={t.title} sub={t.sub} last={i === tiles.length - 1} testID={`more-${t.key}`} onPress={() => openTile(t)} />)}
          </Group>
        </>
      ) : null}
      <SectionTitle title="You" />
      <Group>
        <Row icon="bell" title="Inbox" sub="Every notice sent to you" onPress={() => router.push("/inbox" as never)} />
        {demo ? null : <Row icon="user" title="Account" sub="Name, sign-in and security, devices" onPress={() => router.push("/account" as never)} />}
        {demo ? null : <Row icon="qr" title="Sign in on a computer" sub="Scan the code on its sign-in page" onPress={() => router.push("/approve-signin" as never)} />}
        <Row icon="external" title="Open the school's website" sub={websiteSub(roles, boarding)} last onPress={() => Linking.openURL(currentOrigin())} />
      </Group>
      <SectionTitle title="This phone" />
      <Group>
        <Row icon="school" title="Change school" sub={school?.address} onPress={async () => confirm("Change school", (await signOutWarning()) ?? "You'll be signed out of this school first.", async () => { await signOut(); await chooseSchool(null); })} />
        {demo
          ? <Row icon="exit" title="Exit demo" sub="Back to the demo school's first screen" last onPress={() => { signOut(); }} testID="more-exit-demo" />
          : <Row icon="logout" title="Sign out" last onPress={async () => confirm("Sign out", (await signOutWarning()) ?? "Sign out of danitex School on this phone?", () => { signOut(); })} />}
      </Group>
    </Screen>
  );
}

