// The forum's writing box on the phone (the website's
// web/src/forum/Composer.tsx): Markdown with maths, and above the box its
// tools: a picture (from the camera or the photo library, uploaded as it is
// chosen through POST forums/images), a danitex or YouTube video and a GIF
// (features/learn/ForumMedia), a bank question or a lesson, the maths keys, and Preview, which shows the
// post exactly as readers will see it. Typing @ and the start of a name
// offers the people the screen knows (the thread's writers, a group's
// members): the website leaves a mention to be typed out whole.
//
// Each tool puts its piece in at the cursor, as the website's does, not at
// the end. The pure part (where, and what) is features/learn/compose.ts.
//
// Two shapes: `compact` is the reply bar at the foot of a thread (round
// icon buttons, the send button beside the box as `trailing`); otherwise it
// is the full form of a new thread, with labelled buttons and a tall box.
// The screen keeps the text; pictures uploaded here are remembered so the
// preview can show them before the thread gives their signed addresses.
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { ForumThread } from "@/api/learn";
import { Icon, type IconName } from "@/components/Icon";
import { Button, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { fileForm } from "@/lib/uploadFile";
import { makeStyles, useColors } from "@/lib/theme";
import { MediaButtons } from "./ForumMedia";
import { PostBody } from "./PostBody";
import { usePreviewCards } from "./forumPreview";
import { applyMention, insertBlock, insertMath, MATH_KEYS, mentionAt, mentionChoices, pictureMarkdown, pictureRefusal, type Person, type Sel } from "./compose";
import { pictureType, type Chosen } from "./tutorAttach";

type Tool = "maths" | "preview" | null;

export function ForumComposer({ value, onChange, people = [], compact, placeholder, above, trailing, cards, label = "Your post", testID }: {
  value: string; onChange: (v: string) => void;
  /** Who an @ may mean: the thread's writers or the group's members. */
  people?: Person[];
  compact?: boolean; placeholder?: string;
  /** Over the box: the post being quoted. */
  above?: ReactNode;
  /** Beside the box in the compact shape: the send button. */
  trailing?: ReactNode;
  /** Cards the screen already has (a thread's), so the preview asks only for new ones. */
  cards?: Pick<ForumThread, "questions" | "readings" | "videos" | "images">;
  label?: string; testID?: string;
}) {
  const toast = useToast();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  // The forum's limits and the reader's handle; the forum screens have
  // already asked, so this reads the cache.
  const me = useQuery({ queryKey: ["forums", "me"], queryFn: () => api.get("/api/v1/forums/me"), staleTime: 30_000 });
  const limits = me.data?.limits;
  const [tool, setTool] = useState<Tool>(null);
  const [sel, setSel] = useState<Sel>({ start: value.length, end: value.length });
  // Set only after a tool changed the text, so the cursor lands where the
  // tool says; cleared on the next move, so typing is never held to it.
  const [caret, setCaret] = useState<number | null>(null);
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);

  const at = Math.min(sel.start, value.length);
  const put = (next: { text: string; caret: number }) => {
    onChange(next.text);
    setSel({ start: next.caret, end: next.caret });
    setCaret(next.caret);
    if (tool === "preview") setTool(null);
  };
  const block = (line: string) => put(insertBlock(value, at, line));

  const mention = mentionAt(value, sel.start === sel.end ? at : -1);
  const choices = mention ? mentionChoices(people, mention.query, me.data?.handle ?? "") : [];

  const addPicture = async (from: "camera" | "library") => {
    let c: Chosen | null;
    try { c = await choosePicture(from); } catch (e) { toast((e as Error).message, { error: true }); return; }
    if (!c) return;
    const no = pictureRefusal(c, limits?.image_max_upload_bytes ?? 0);
    if (no) { toast(no, { error: true }); return; }
    setUploading(true);
    try {
      const img = await api.upload("/api/v1/forums/images", await fileForm(c));
      setPictures((p) => ({ ...p, [img.key]: img.url }));
      block(pictureMarkdown(img.key, c.name.replace(/\.[a-z]+$/i, "").replace(/[-_]+/g, " ").replace(/^(IMG|image|photo)\s*\d*$/i, "")));
    } catch (e) {
      toast((e as Error).message, { error: true });
    }
    setUploading(false);
  };
  const askPicture = () => {
    if (Platform.OS === "web") { addPicture("library"); return; }
    Alert.alert("Add a picture", undefined, [
      { text: "Take a photo", onPress: () => addPicture("camera") },
      { text: "Choose a photo", onPress: () => addPicture("library") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const tools = (
    <View style={[st.tools, !compact && { gap: 8, flexWrap: "wrap" }]}>
      {limits?.images_on ? (
        compact ? <Round icon="image" label="Add a picture" busy={uploading} onPress={askPicture} testID="compose-picture" />
          : <Button small icon="image" label="Picture" busy={uploading} onPress={askPicture} testID="compose-picture" />
      ) : null}
      <MediaButtons compact={compact} gifSearch={!!limits?.gif_search} onLine={block} />
      {compact ? <Round icon="sigma" label="Maths keys" on={tool === "maths"} onPress={() => setTool(tool === "maths" ? null : "maths")} testID="compose-maths" />
        : <Button small icon="sigma" label="Maths" kind={tool === "maths" ? "outline" : "quiet"} onPress={() => setTool(tool === "maths" ? null : "maths")} testID="compose-maths" />}
      {compact ? <Round icon="eye" label={tool === "preview" ? "Back to writing" : "Preview"} on={tool === "preview"} disabled={!value.trim()} onPress={() => setTool(tool === "preview" ? null : "preview")} testID="compose-preview" />
        : <Button small icon="eye" label={tool === "preview" ? "Write" : "Preview"} kind={tool === "preview" ? "outline" : "quiet"} disabled={!value.trim()} onPress={() => setTool(tool === "preview" ? null : "preview")} testID="compose-preview" />}
    </View>
  );

  const box = (
    <TextInput value={value} onChangeText={(v) => { setCaret(null); onChange(v); }} placeholder={placeholder} placeholderTextColor={colors.subtle} multiline
      selection={caret !== null ? { start: caret, end: caret } : undefined}
      onSelectionChange={(e) => { setSel(e.nativeEvent.selection); if (caret !== null) setCaret(null); }}
      style={compact ? st.compactInput : st.input} accessibilityLabel={label} testID={testID} />
  );

  return (
    <View style={{ gap: compact ? 6 : 10 }}>
      {above}
      {tools}
      {tool === "maths" ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6 }} testID="math-keys">
          {MATH_KEYS.map((k) => (
            <Pressable key={k.id} onPress={() => put(insertMath(value, sel, k))} style={({ pressed }) => [st.key, pressed && { backgroundColor: b.soft }]}
              accessibilityRole="button" accessibilityLabel={k.name} testID={`math-${k.id}`}>
              <Text style={st.keyFace}>{k.face}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {tool === "preview" && value.trim() ? <Preview body={value} pictures={pictures} cards={cards} compact={compact} /> : null}
      {choices.length > 0 ? (
        <View style={st.mentions} testID="mention-choices">
          {choices.map((p) => (
            <Pressable key={p.handle} onPress={() => mention && put(applyMention(value, mention, p.handle))} style={({ pressed }) => [st.mention, pressed && { backgroundColor: colors.well }]}
              accessibilityRole="button" accessibilityLabel={`Mention ${p.name}`} testID={`mention-${p.handle}`}>
              <Text style={{ color: colors.text, fontWeight: "700" }} numberOfLines={1}>{p.name}</Text>
              <Text style={text.small}>{`@${p.handle}`}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {compact ? <View style={st.compactRow}>{box}{trailing}</View> : box}
      {/* The count, as the website's composer always shows it; in the reply
          bar only once the post nears its limit (a tenth left), so the bar
          stays one line for an ordinary reply. */}
      {limits?.post_max_chars && (!compact || [...value].length >= limits.post_max_chars * 0.9) ? (
        <Text style={[text.small, { textAlign: "right" }, [...value].length > limits.post_max_chars && { color: colors.danger }]} testID="compose-count">
          {`${[...value].length.toLocaleString("en-GB")} / ${limits.post_max_chars.toLocaleString("en-GB")}`}
        </Text>
      ) : null}
    </View>
  );
}

/** The post as readers will see it: its pictures from this box's uploads
 * (or the thread's), and the cards it shows, asked for once each. */
function Preview({ body, pictures, cards, compact }: { body: string; pictures: Record<string, string>; cards?: Pick<ForumThread, "questions" | "readings" | "videos" | "images">; compact?: boolean }) {
  const all = usePreviewCards(body, cards);
  const st = useSt();
  return (
    <ScrollView style={[st.preview, compact && { maxHeight: 260 }]} contentContainerStyle={{ padding: 12 }} nestedScrollEnabled testID="compose-preview-body">
      <PostBody body={body} cards={{ ...all, images: { ...(cards?.images ?? {}), ...pictures } }} />
    </ScrollView>
  );
}

function Round({ icon, label, onPress, on, busy, disabled, testID }: { icon: IconName; label: string; onPress: () => void; on?: boolean; busy?: boolean; disabled?: boolean; testID?: string }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} style={[st.round, on && { backgroundColor: b.soft }, disabled && { opacity: 0.45 }]} hitSlop={4}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on, disabled: !!(disabled || busy) }} testID={testID}>
      {busy ? <ActivityIndicator color={b.primary} /> : <Icon name={icon} size={20} color={on ? b.primary : colors.muted} />}
    </Pressable>
  );
}

/** A photo from the camera or the library, as JPEG at 0.7 (as the tutor's
 * attach does: a phone photo of a page is several MB as taken, and the
 * words stay readable at 0.7; the picker also turns HEIC into JPEG). */
async function choosePicture(from: "camera" | "library"): Promise<Chosen | null> {
  const ask = from === "camera" ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
  const perm = await ask();
  if (!perm.granted) throw new Error(from === "camera"
    ? "danitex may not use the camera. Allow it in Settings to take a photo."
    : "danitex may not open your photos. Allow it in Settings to add one.");
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7, exif: false };
  const r = from === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const name = a.fileName || `photo.${(a.mimeType ?? "image/jpeg").split("/")[1] ?? "jpg"}`;
  return { uri: a.uri, name, type: a.mimeType ?? pictureType({ name }) ?? "image/jpeg", size: a.fileSize ?? 1 };
}

const useSt = makeStyles((colors) => ({
  tools: { flexDirection: "row", alignItems: "center" },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  key: { minWidth: 44, height: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  keyFace: { color: colors.text, fontSize: 17, fontWeight: "600" },
  preview: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.bg },
  mentions: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.card, overflow: "hidden" },
  mention: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  compactRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  compactInput: { flex: 1, minHeight: 44, maxHeight: 140, borderRadius: 22, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: colors.text },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, paddingTop: 12, minHeight: 180, textAlignVertical: "top", fontSize: 16, color: colors.text, backgroundColor: colors.input },
}));
