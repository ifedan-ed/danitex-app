// A reader's highlights, as a list: the words marked in their colour, the
// note on them, and the ways to recolour, write a note or take one off
// (PUT and DELETE /api/v1/library/highlights/{id}). Used under a chapter
// (that chapter's marks), on the book's My highlights screen (all of them,
// by chapter) and, one at a time, when a highlight is tapped in the text.
// A highlight whose words are no longer in the book says so and is
// otherwise like any other: it is the reader's, with its colour and note.
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Button, tap, useText, useToast } from "@/components/ui";
import { makeStyles, useColors, useScheme } from "@/lib/theme";
import { COLOURS, colourName, edge, swatches, type Highlight } from "./highlights";

export function HighlightList({ marks, slug }: { marks: readonly Highlight[]; slug: string }) {
  return <View style={{ gap: 10 }}>{marks.map((m) => <HighlightItem key={m.id} m={m} slug={slug} />)}</View>;
}

export function HighlightItem({ m, slug }: { m: Highlight; slug: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const swatch = swatches[useScheme()];
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(m.note ?? "");
  const refresh = () => qc.invalidateQueries({ queryKey: ["library", "highlights", slug] });
  const change = useMutation({
    mutationFn: (body: { colour?: Highlight["colour"]; note?: string }) => api.put("/api/v1/library/highlights/{id}", body, { params: { id: m.id } }),
    onSuccess: () => { setEditing(false); refresh(); },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  const drop = useMutation({
    mutationFn: () => api.del("/api/v1/library/highlights/{id}", { params: { id: m.id } }),
    onSuccess: () => { toast("Highlight taken off"); refresh(); },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <View style={[st.item, { borderLeftColor: edge[m.colour] }]} testID={`highlight-${m.id}`}>
      <View style={[st.quote, { backgroundColor: swatch[m.colour] }]}><MathText text={m.quote} style={st.quoteText} /></View>
      {editing ? (
        <View style={{ gap: 8 }}>
          <TextInput value={note} onChangeText={setNote} multiline maxLength={2000} placeholder="A note on these words" placeholderTextColor={colors.subtle}
            style={st.input} accessibilityLabel="Note" autoFocus />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button small label="Cancel" onPress={() => { setNote(m.note ?? ""); setEditing(false); }} style={{ flex: 1 }} />
            <Button small kind="primary" label="Save the note" busy={change.isPending} onPress={() => change.mutate({ note: note.trim() })} style={{ flex: 1 }} />
          </View>
        </View>
      ) : m.note ? <MathText text={m.note} style={text.body} /> : null}
      {!m.anchor ? (
        <Text style={st.lost}>Could not be placed: the book has changed since you marked this, and these words are no longer in the chapter.</Text>
      ) : null}
      <View style={st.tools}>
        {COLOURS.map((c) => (
          <Pressable key={c} onPress={() => { if (c !== m.colour) { tap(); change.mutate({ colour: c }); } }} hitSlop={6}
            style={[st.dot, { backgroundColor: swatch[c], borderColor: edge[c] }, c === m.colour && st.dotOn]}
            accessibilityRole="button" accessibilityState={{ selected: c === m.colour }} accessibilityLabel={`${colourName[c]} highlight`} />
        ))}
        <View style={{ flex: 1 }} />
        {!editing ? (
          <Pressable onPress={() => setEditing(true)} hitSlop={8} style={st.tool} accessibilityRole="button" accessibilityLabel={m.note ? "Change the note" : "Add a note"}>
            <Icon name="edit" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => drop.mutate()} disabled={drop.isPending} hitSlop={8} style={st.tool} accessibilityRole="button"
          accessibilityLabel={`Remove the highlight on ${m.quote.slice(0, 40)}`}>
          <Icon name="trash" size={18} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  item: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderLeftWidth: 4 },
  quote: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 4 },
  quoteText: { color: colors.text, fontSize: 15.5, lineHeight: 22 },
  lost: { color: colors.muted, fontSize: 13.5, lineHeight: 19, fontStyle: "italic" },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, padding: 10, minHeight: 70, fontSize: 15.5, color: colors.text, backgroundColor: colors.input, textAlignVertical: "top" },
  tools: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5 },
  dotOn: { borderWidth: 3 },
  tool: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
}));
