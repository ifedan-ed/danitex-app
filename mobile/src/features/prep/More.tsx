// danitex Prep's More tab: everything a learner reaches less often than the
// four tabs, as the website's menu has it: their saved questions, history
// and offline packs (fork A's screens), scholarships (and mentoring, for
// someone in one), the forums, help, the inbox, the account, signing a
// computer in, and signing out.
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Group, Row, SectionTitle, useText } from "@/components/ui";
import { useSession } from "@/lib/session";
import { gutter } from "@/lib/theme";
import { SchoolRequests } from "@/features/shared/MySchools";

export function PrepMore() {
  const text = useText();
  const { signOut } = useSession();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get("/api/v1/auth/me") });
  const unread = useQuery({ queryKey: ["inbox-unread"], queryFn: () => api.get("/api/v1/me/inbox/unread"), staleTime: 60_000 });
  // Mentoring shows only for someone in one (a scholar, a mentor or a
  // manager), as the website's menu decides it (layout/useRoles.ts).
  const mentoring = useQuery({ queryKey: ["mentoring", "mine"], queryFn: () => api.get("/api/v1/mentoring"), staleTime: 60_000 });
  const inMentoring = (mentoring.data?.mentoring?.length ?? 0) > 0 || (mentoring.data?.manages?.length ?? 0) > 0;
  const go = (path: string) => () => router.push(path as never);
  const count = unread.data?.unread ?? 0;
  return (
    <Screen title="More" back={false} refreshing={me.isRefetching} onRefresh={() => { me.refetch(); unread.refetch(); mentoring.refetch(); }}>
      {me.data ? (
        <Group>
          <Row icon="user" title={me.data.name} sub={me.data.email.endsWith("@nomail.danitex.org") ? "Your account" : me.data.email} onPress={go("/account")} last testID="more-account" />
        </Group>
      ) : null}
      {/* A school asking to link the account waits on the learner: shown
          where they look, not only deep in the account. */}
      <SchoolRequests />
      <SectionTitle title="Your practice" />
      <Group>
        <Row icon="bookmark" title="Saved questions" onPress={go("/prep/saved")} />
        <Row icon="history" title="History" sub="Every session you've done" onPress={go("/prep/history")} />
        <Row icon="pack" title="Question packs" sub="Download and practise offline" onPress={go("/prep/packs")} last />
      </Group>
      <SectionTitle title="Scholarships" />
      <Group>
        <Row icon="award" title="Scholarships" sub="Apply, and sit the paper on screen" onPress={go("/scholarships")} last={!inMentoring} testID="more-scholarships" />
        {inMentoring ? <Row icon="users" title="Mentoring" sub="Your mentor, meetings and career pathway" onPress={go("/mentoring")} last testID="more-mentoring" /> : null}
      </Group>
      <SectionTitle title="Community and help" />
      <Group>
        <Row icon="bell" title="Inbox" right={count ? <Badge tone="brand" label={String(count)} /> : undefined} onPress={go("/inbox")} />
        <Row icon="forum" title="Forums" sub="Ask and answer with other learners" onPress={go("/forums")} />
        <Row icon="help" title="Help" sub="Ike, or read the help articles" onPress={go("/help")} last />
      </Group>
      <SectionTitle title="Account" />
      <Group>
        <Row icon="qr" title="Sign in on a computer" sub="Scan the code on its sign-in page" onPress={go("/approve-signin")} />
        <Row icon="shield" title="Sign-in & security" onPress={go("/account")} last />
      </Group>
      <View style={{ padding: gutter, gap: 10 }}>
        <Button kind="danger" icon="logout" label="Sign out" onPress={() => signOut()} testID="more-signout" />
        <Text style={[text.small, { textAlign: "center" }]}>danitex Prep</Text>
      </View>
    </Screen>
  );
}
