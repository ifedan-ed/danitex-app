// "Ask the tutor about this" on the phone, as the website's AskTutor.tsx (the
// sheet and its provider here; the button and long press in askControls.tsx):
// under an explanation (practice, the review of a practice, a mock or a CBT,
// saved questions, an offline pack) an "Ask about this" button, and a long
// press on any paragraph of an explanation or a lesson to ask about that
// paragraph — what selecting words does on the website, made for a thumb.
// Either opens the tutor in a sheet over the question with the box filled in
// ready to send or change; the first message carries the question's id and
// the paragraph, and the tutor reads the stored explanation first.
//
// The conversation is an ordinary one (POST /tutor/conversations), so it
// stays in the Tutor tab's list, and "Open in Tutor" carries it on there.
//
// The rules are the tutor's own: only in danitex Prep (a school's app has
// no tutor), only while the tutor is on, never while sitting a school's
// exam (the API refuses with 409 then too).
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Sheet } from "@/components/Sheet";
import { tap } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { VARIANT } from "@/lib/config";
import { makeStyles, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";
import { shownAnswer } from "@/features/prep/player";
import type { About } from "./ask";
import { AskCtx, type Open } from "./askControls";
import { TutorChat } from "./TutorChat";

export function AskTutorProvider({ children }: { children: ReactNode }) {
  const prep = VARIANT === "prep";
  const status = useQuery({ queryKey: ["tutor", "status"], queryFn: () => api.get("/api/v1/tutor"), enabled: prep, staleTime: 30_000 });
  const offered = prep && status.data?.enabled === true && !status.data.sitting_exam;
  const qc = useQueryClient();
  // Each opening is its own sheet and, once a message is sent, its own
  // conversation: asking about the next question never adds to the last.
  const [asking, setAsking] = useState<{ about: About; n: number } | null>(null);
  const [conv, setConv] = useState<number | null>(null);
  const open = useCallback<Open>((about) => {
    tap();
    setConv(null);
    setAsking((a) => ({ about, n: (a?.n ?? 0) + 1 }));
  }, []);
  const close = useCallback(() => setAsking(null), []);
  const start = useCallback(async () => {
    const c = await api.post("/api/v1/tutor/conversations", { subject_id: asking?.about.subjectId, targets: [] });
    void qc.invalidateQueries({ queryKey: ["tutor", "conversations"] });
    return c.id;
  }, [asking, qc]);
  const carryOn = () => {
    if (conv === null) return;
    setAsking(null);
    router.push(`/tutor/${conv}`);
  };

  return (
    <AskCtx.Provider value={offered ? open : null}>
      {children}
      {offered ? (
        <Sheet open={asking !== null} onClose={close} title="Ask the tutor" tall testID="ask-sheet">
          {asking ? (
            <TutorChat key={asking.n} id={conv} start={start} onStarted={setConv} about={asking.about} bottom={10} inline
              header={<AskHead about={asking.about} onCarryOn={conv !== null ? carryOn : undefined} />} />
          ) : null}
        </Sheet>
      ) : null}
    </AskCtx.Provider>
  );
}

/** Above the conversation: the question being asked about, one line until
 * tapped open (so it is never more than a tap away from the chat), and,
 * once the conversation exists, the way to carry it on in the Tutor tab. */
function AskHead({ about, onCarryOn }: { about: About; onCarryOn?: () => void }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const [open, setOpen] = useState(false);
  if (!about.stem && !onCarryOn) return null;
  return (
    <View style={st.head}>
      {about.stem ? (
        <Pressable onPress={() => setOpen((o) => !o)} style={st.question} accessibilityRole="button" accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? "Hide the question" : "Show the question"} testID="ask-question">
          <View style={st.questionTop}>
            <Text style={st.label}>This question</Text>
            <Icon name={open ? "up" : "down"} size={18} color={colors.muted} />
          </View>
          {open ? (
            <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
              <MathText text={about.stem} style={st.stem} />
              {about.answer ? <MathText text={`Your answer: ${shownAnswer(about.answer)}`} style={st.line} /> : null}
              {about.correctAnswer ? <MathText text={`Answer: ${shownAnswer(about.correctAnswer)}`} style={[st.line, { color: colors.okFg }]} /> : null}
            </ScrollView>
          ) : <Text style={st.stem} numberOfLines={1}>{plainTitle(about.stem.replace(/\s+/g, " "))}</Text>}
        </Pressable>
      ) : null}
      {onCarryOn ? (
        <Pressable onPress={onCarryOn} style={st.carry} accessibilityRole="link" hitSlop={6} testID="ask-open-tutor">
          <Text style={[st.carryText, { color: b.primary }]}>Open in Tutor</Text>
          <Icon name="right" size={16} color={b.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  head: { gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  question: { backgroundColor: colors.well, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  questionTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { color: colors.muted, fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  stem: { color: colors.text, fontSize: 15, lineHeight: 21 },
  line: { color: colors.muted, fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  carry: { flexDirection: "row", alignItems: "center", alignSelf: "flex-end", gap: 2, minHeight: 32 },
  carryText: { fontWeight: "700", fontSize: 14.5 },
}));
