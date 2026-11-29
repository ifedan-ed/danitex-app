// An organisation's page: who it is and its programmes, open or closed
// (drafts are never public), as the website's /s/<org>
// (web/src/programmes/public/OrgPublicPage.tsx). Each programme opens its
// own page, where the learner registers. A programme is said to be
// registering by its closing time as well as its status, as the programme
// page does, so one whose date has passed is not offered as open.
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Empty, ErrorBox, Group, Loading, Row, SectionTitle, useText } from "@/components/ui";
import { openLink } from "@/lib/links";
import { gutter, makeStyles } from "@/lib/theme";
import { OrgMark } from "@/features/scholarships/parts";
import { orgProgrammeLine } from "@/features/scholarships/rules";

export default function OrganisationPage() {
  const st = useSt();
  const text = useText();
  const { org } = useLocalSearchParams<{ org: string }>();
  const slug = String(org);
  const q = useQuery({ queryKey: ["organisation", slug], queryFn: () => api.get("/api/v1/s/{org}", { params: { org: slug } }) });
  const d = q.data;
  const programmes = d?.programmes ?? [];
  return (
    <Screen title={d?.organisation.name ?? "Scholarships"} refreshing={q.isRefetching} onRefresh={() => q.refetch()} testID="organisation">
      {q.isPending ? <Loading /> : q.error || !d ? (
        q.error && (q.error as { status?: number }).status !== 404
          ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} />
          : <Empty icon="award" title="No such organisation" text="Check the address on the flyer." />
      ) : (
        <>
          <View style={st.hero}>
            <OrgMark logo={d.organisation.logo_url} name={d.organisation.name} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={text.h2}>{d.organisation.name}</Text>
              {d.organisation.tagline ? <Text style={text.muted} numberOfLines={3}>{d.organisation.tagline}</Text> : null}
            </View>
          </View>
          <SectionTitle title="Programmes" />
          {programmes.length === 0 ? <Text style={[text.muted, st.pad]}>Nothing is open just now.</Text> : (
            <Group>
              {programmes.map((p, i) => (
                <Row key={p.slug} icon="award" title={p.name} sub={orgProgrammeLine(p)} last={i === programmes.length - 1}
                  onPress={() => router.push(`/scholarships/${slug}/${p.slug}` as never)} testID={`organisation-${p.slug}`} />
              ))}
            </Group>
          )}
          {d.organisation.website ? (
            <Group style={{ marginTop: 16 }}>
              <Row icon="external" title={`${d.organisation.name}'s website`} onPress={() => openLink(d.organisation.website)} last />
            </Group>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  hero: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: gutter, paddingTop: 4 },
  pad: { paddingHorizontal: gutter, color: colors.muted },
}));
