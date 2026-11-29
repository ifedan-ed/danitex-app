// What sits under a question wherever a learner meets it after answering
// (the review, a result's missed questions): "Save question", which keeps it
// in Saved questions (web/src/prep/BookmarkButton.tsx), and "Report a
// problem" (QuestionReport.tsx, the app's one report sheet).
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { request } from "@/api/client";
import type { Session } from "@/api/prep";
import { Button, useToast } from "@/components/ui";
import { withBookmark } from "./questionMeta";
import { QuestionReport } from "./QuestionReport";

/** Save a question to Saved questions, or take it out. With sessionId, the
 * cached session learns it too, so the review and the result agree. */
export function SaveQuestion({ questionId, saved, sessionId }: { questionId: number; saved: boolean; sessionId?: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [on, setOn] = useState(saved);
  const go = useMutation({
    mutationFn: (next: boolean) => request({ method: next ? "PUT" : "DELETE", path: `/api/v1/prep/bookmarks/${questionId}` }),
    onSuccess: (_r, next) => {
      setOn(next);
      toast(next ? "Saved to Saved questions" : "Taken out of Saved questions");
      qc.invalidateQueries({ queryKey: ["prep", "saved"] });
      if (sessionId) qc.setQueryData(["prep", "session", sessionId], (s: Session | undefined) => withBookmark(s, questionId, next));
    },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <Button small kind={on ? "outline" : "quiet"} icon={on ? "bookmarkFill" : "bookmark"} label={on ? "Saved" : "Save question"}
      busy={go.isPending} onPress={() => go.mutate(!on)} testID={`save-${questionId}`} />
  );
}

/** The row under a question: save (when the question can be saved there) and report. */
export function QuestionActions({ questionId, saved, sessionId }: { questionId: number; saved?: boolean; sessionId?: number }) {
  // Keyed on `saved` too: the button keeps its own state once made, so
  // fresher data (the session read again) makes it anew rather than leaving
  // it on what the first, older reading said.
  return (
    <View style={st.actions}>
      {saved !== undefined ? <SaveQuestion key={`s${questionId}-${saved}`} questionId={questionId} saved={saved} sessionId={sessionId} /> : null}
      {/* In a box of its own, which the row centres: the link sets itself to
          the top (alignSelf), so beside Save it sat above the button's middle. */}
      <View><QuestionReport key={`r${questionId}`} questionId={questionId} /></View>
    </View>
  );
}

const st = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
});
