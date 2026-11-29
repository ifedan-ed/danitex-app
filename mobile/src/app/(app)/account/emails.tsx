// Every email on the account, as the website's Your account lists them
// (web/src/account/EmailsPanel.tsx, on the person's own page): the one it
// goes by first, and who added each. The person signs in with any of them.
// Taking one off or linking a new one is done by the school or danitex
// support, as on the website (the API has no call for the person to do
// it); an account made with a phone number adds its first email from
// account/email.tsx, confirmed it's them there.
import { router } from "expo-router";

import { Screen } from "@/components/Screen";
import { Badge, ErrorBox, Group, Loading, Row } from "@/components/ui";
import { addedByWords, ownEmails } from "@/features/shared/account";
import { useMySchools } from "@/features/shared/MySchools";

export default function Emails() {
  const q = useMySchools();
  const list = ownEmails(q.data?.account.emails);
  return (
    <Screen title="Your emails" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : list.length === 0 ? (
        <Group>
          <Row icon="plus" title="Add an email" onPress={() => router.push("/account/email")} last testID="emails-add" />
        </Group>
      ) : (
        <Group>
          {list.map((e, i) => (
            <Row key={e.email} icon="mail" title={e.email} sub={addedByWords(e)} last={i === list.length - 1}
              right={e.main ? <Badge tone="brand" label="Main" /> : null} />
          ))}
        </Group>
      )}
    </Screen>
  );
}
