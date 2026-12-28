// The school's ready-made comments under a remark's box: a panel to pick one
// from, each already with the child's first name in it. Picking one fills the
// box, which is then edited and saved like anything typed. The lists are kept
// on the website (School settings).
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Sheet } from "@/components/Sheet";
import { Button, ErrorBox, Loading, Note } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { filled, picked } from "./comments";
import { errText } from "./hooks";

const pageSize = 10;

export function CommentPicker({ kind, office, firstName, value, onChange }: {
  kind: "teacher" | "principal"; office: boolean; firstName: string; value: string; onChange: (text: string) => void;
}) {
  const st = useSt();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const [page, setPage] = useState(0);
  const [full, setFull] = useState(false);
  const q = useQuery({ queryKey: ["school", "comments"], queryFn: () => api.get("/api/v1/results/comments"), enabled: open });
  const list = q.data?.[kind] ?? [];
  const needle = find.trim().toLowerCase();
  const found = list.filter((c) => filled(c, firstName).toLowerCase().includes(needle));
  const pages = Math.ceil(found.length / pageSize);
  const show = () => { setFind(""); setPage(0); setFull(false); setOpen(true); };
  const pick = (c: string) => {
    const text = picked(value, c, list, firstName);
    if (text === null) { setFull(true); return; }
    onChange(text);
    setOpen(false);
  };
  return (
    <>
      <Pressable onPress={show} style={st.open} accessibilityRole="button"
        accessibilityLabel={kind === "teacher" ? "Ready-made comments for the form teacher's remark" : "Ready-made comments for the principal's remark"}>
        <Text style={st.openText}>Ready-made comments</Text>
      </Pressable>
      <Sheet open={open} title="Ready-made comments" onClose={() => setOpen(false)}>
        {q.isPending ? <Loading /> : q.error ? <ErrorBox message={errText(q.error)} /> : list.length === 0 ? (
          <Note text={office ? "Your school has none yet. Add them on the website, in School settings." : "Your school has none yet. A school admin adds them on the website."} style={{ margin: 16 }} />
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
            {full ? <Note text="That comment does not fit: a remark holds 500 characters." style={{ margin: 12 }} /> : null}
            {list.length > pageSize ? (
              <TextInput value={find} onChangeText={(t) => { setFind(t); setPage(0); }} placeholder="Find a comment" placeholderTextColor={colors.subtle} style={st.find} accessibilityLabel="Find a comment" />
            ) : null}
            {found.length === 0 ? <Text style={st.none}>No comment matches.</Text> : null}
            {found.slice(page * pageSize, (page + 1) * pageSize).map((c) => (
              <Pressable key={c} onPress={() => pick(c)} style={st.row} accessibilityRole="button">
                <Text style={st.text}>{filled(c, firstName)}</Text>
              </Pressable>
            ))}
            {pages > 1 ? (
              <View style={st.pages}>
                <Button small label="Previous" disabled={page === 0} onPress={() => setPage(page - 1)} />
                <Text style={st.none}>{`${page + 1} of ${pages}`}</Text>
                <Button small label="Next" disabled={page + 1 >= pages} onPress={() => setPage(page + 1)} />
              </View>
            ) : null}
          </ScrollView>
        )}
      </Sheet>
    </>
  );
}

const useSt = makeStyles((colors) => ({
  open: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  openText: { color: colors.text, fontSize: 15, fontWeight: "700", textDecorationLine: "underline" },
  find: { margin: 12, minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  row: { minHeight: 48, justifyContent: "center", paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  text: { color: colors.text, fontSize: 16, lineHeight: 22 },
  none: { color: colors.muted, fontSize: 14, paddingHorizontal: 18, paddingVertical: 12 },
  pages: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingTop: 10 },
}));
