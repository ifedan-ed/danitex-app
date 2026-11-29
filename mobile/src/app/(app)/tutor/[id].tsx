// One conversation with the tutor, from the Tutor tab's list or from "Open
// in Tutor" in the ask sheet: the conversation itself is TutorChat (shared
// with that sheet), here in a screen that gives way to the keyboard.
//
// As the website's conversation page (web/src/tutor/TutorChatPage.tsx): the
// head offers "What you asked", the learner's own questions in order (from
// two on: one question needs no contents), each bringing its bubble into
// view, and Delete, which asks first and then goes back to the list.
import { useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { TutorMessage } from "@/api/learn";
import { api, plainMessage } from "@/api/client";
import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { makeStyles, useColors } from "@/lib/theme";
import { threadKey, TutorChat } from "@/features/learn/TutorChat";
import { turns } from "../../../../../web/src/tutor/turns";

export default function TutorThread() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = useToast();
  const b = useBrand();
  const st = useSt();
  const colors = useColors();
  // The same query as the chat's, so the title costs no second request.
  const thread = useQuery({ queryKey: threadKey(id), queryFn: () => api.get("/api/v1/tutor/conversations/{id}", { params: { id } }), enabled: id > 0 });
  const asked = turns((thread.data?.messages ?? []) as TutorMessage[]);
  const [contents, setContents] = useState(false);
  const jump = useRef<((messageId: number) => void) | null>(null);
  const remove = useMutation({
    mutationFn: () => api.del("/api/v1/tutor/conversations/{id}", { params: { id } }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: threadKey(id) });
      void qc.invalidateQueries({ queryKey: ["tutor", "conversations"] });
      router.back();
    },
    onError: (e) => toast(plainMessage(e), { error: true }),
  });
  const confirmDelete = () => Alert.alert("Delete this conversation for good?", "Its messages go too. This cannot be undone.", [
    { text: "Keep it", style: "cancel" },
    { text: "Yes, delete", style: "destructive", onPress: () => remove.mutate() },
  ]);

  const head = thread.data ? (
    <View style={st.head}>
      {asked.length >= 2 ? (
        <Pressable onPress={() => setContents(true)} style={st.headBtn} accessibilityRole="button" accessibilityLabel="What you asked" hitSlop={4} testID="tutor-contents">
          <Icon name="lists" size={22} color={colors.text} />
        </Pressable>
      ) : null}
      <Pressable onPress={confirmDelete} disabled={remove.isPending} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Delete" hitSlop={4} testID="tutor-delete">
        <Icon name="trash" size={21} color={remove.isPending ? colors.subtle : colors.text} />
      </Pressable>
    </View>
  ) : null;

  return (
    <Screen title={thread.data?.conversation.title || "Tutor"} scroll={false} right={head}>
      <KeyboardRoom>
        <TutorChat id={id} bottom={Math.max(insets.bottom, 10)} jumpRef={jump} />
      </KeyboardRoom>
      <Sheet open={contents} title="What you asked" onClose={() => setContents(false)} testID="tutor-contents-sheet">
        {asked.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" testID={`tutor-turn-${t.id}`} style={({ pressed }) => [st.turn, pressed && { opacity: 0.6 }]}
            // The sheet closes first, then the thread scrolls under it.
            onPress={() => { setContents(false); setTimeout(() => jump.current?.(t.id), 250); }}>
            <Text style={[st.turnN, { color: b.primary }]}>{t.n}</Text>
            <Text style={st.turnText} numberOfLines={2}>{t.label}</Text>
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  head: { flexDirection: "row", gap: 2, marginRight: 4 },
  headBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  turn: { flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  turnN: { minWidth: 20, fontSize: 15, fontWeight: "800" },
  turnText: { flex: 1, color: colors.text, fontSize: 15.5, lineHeight: 21 },
}));
