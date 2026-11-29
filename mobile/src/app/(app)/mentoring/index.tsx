// Mentoring for scholarships, the person's own (docs/mentoring.md; the
// website's /mentoring, web/src/mentoring/MentoringHome.tsx): a scholar's
// mentor (and mentors before, read only), and for a mentor the scholars
// they mentor now. Each opens its conversation, meetings and career
// pathway. The managers' overview of an organisation stays on the website.
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Card, Empty, ErrorBox, Loading, SectionTitle, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { answerBadge, initials, lagosShort, type MyMentoring } from "@/features/mentoring/rules";

export default function MentoringHome() {
  const text = useText();
  const q = useQuery({ queryKey: ["mentoring", "mine"], queryFn: () => api.get("/api/v1/mentoring") });
  const rows = q.data?.mentoring ?? [];
  const mentor = rows.filter((r) => r.side === "mentor");
  const scholar = rows.filter((r) => r.side === "scholar");
  const manages = q.data?.manages ?? [];
  return (
    <Screen title="Mentoring" refreshing={q.isRefetching} onRefresh={() => q.refetch()} testID="mentoring">
      {q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : (
        <>
          <Text style={[text.muted, { paddingHorizontal: gutter }]}>
            {mentor.length > 0 ? "The scholars you mentor: your conversations, meetings and their career pathways." : "Your mentor, your meetings and your career pathway."}
          </Text>
          {rows.length === 0 ? (
            <Empty icon="users" title="No mentoring yet" text={manages.length > 0
              ? "Assign scholars to mentors from the organisation’s overview on the website."
              : "When a scholarship’s organisation gives you a mentor, or asks you to mentor a scholar, it shows here."} />
          ) : (
            <>
              {mentor.length > 0 ? <List title="Your scholars" rows={mentor} /> : null}
              {scholar.length > 0 ? <List title={mentor.length > 0 ? "Your own mentors" : "Your mentor"} rows={scholar} /> : null}
            </>
          )}
          {manages.length > 0 ? <Text style={[text.small, { paddingHorizontal: gutter, marginTop: 18 }]}>The organisation’s overview, assigning mentors and booking for any scholar, are on the website.</Text> : null}
        </>
      )}
    </Screen>
  );
}

function List({ title, rows }: { title: string; rows: MyMentoring[] }) {
  const b = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  return (
    <>
      <SectionTitle title={title} />
      <View style={{ gap: 10, paddingHorizontal: gutter }}>
        {rows.map((r) => {
          const who = r.side === "mentor" ? r.scholar : r.mentor;
          const answer = r.active ? answerBadge(r.scholar_answer, r.side) : null;
          return (
            <Card key={r.id} onPress={() => router.push(`/mentoring/${r.id}` as never)} testID={`mentoring-${r.id}`}>
              <View style={st.row}>
                <View style={[st.avatar, { backgroundColor: b.soft }]}><Text style={[st.avatarText, { color: b.primary }]}>{initials(who)}</Text></View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={st.name}>{who}</Text>
                  <Text style={text.small} numberOfLines={1}>{`${r.organisation.name} · ${r.programme}`}</Text>
                  {r.last_body ? <Text style={text.muted} numberOfLines={2}>{r.last_body}</Text> : null}
                  <View style={st.side}>
                    {!r.active ? <Badge label={r.scholar_answer === "declined" ? "Declined" : "Ended"} /> : null}
                    {answer ? <Badge tone={answer.tone} label={answer.label} /> : null}
                    {r.unread > 0 ? <Badge tone="brand" label={`${r.unread} new`} /> : null}
                    {r.next_meeting ? <View style={st.next}><Icon name="calendar" size={14} color={colors.muted} /><Text style={text.small}>{lagosShort(r.next_meeting)}</Text></View> : null}
                  </View>
                </View>
                <Icon name="right" size={18} color={colors.subtle} />
              </View>
            </Card>
          );
        })}
      </View>
    </>
  );
}

const useSt = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800", fontSize: 16 },
  name: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  side: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 4 },
  next: { flexDirection: "row", alignItems: "center", gap: 4 },
}));
