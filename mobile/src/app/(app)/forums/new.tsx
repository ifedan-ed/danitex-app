// Starting a thread on a board, or in a study group (?group=): a title, the
// text in the forum's writing box (features/learn/ForumComposer: Markdown
// with maths and its keys, a picture, a danitex or YouTube video, a GIF,
// Preview, and @mentions of a group's members) and whether it is a question,
// which can then have an accepted answer. From a bank question's
// discussions (?question=, and ?video= for Discuss this video) the post
// opens with the question and the video, as the website's NewThreadPage
// writes it. A post the spam check holds says so rather than disappearing.
// Someone banned from posting sees why instead of the form (the server
// would refuse the post anyway), and a new account the website's note on
// its slower posting and links (web/src/forum/rules.ts).
import { useState } from "react";
import { Switch, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Button, ErrorBox, Note, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { ForumComposer } from "@/features/learn/ForumComposer";
import { showSupport } from "@/features/learn/ForumParts";
import { postProblems } from "@/features/learn/compose";
import { newAccountNote } from "../../../../../web/src/forum/rules";

export default function NewThread() {
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const where = useLocalSearchParams<{ board?: string; group?: string; question?: string; video?: string }>();
  const board = String(where.board ?? "");
  const group = Number(where.group ?? 0);
  // From a bank question's discussions (?question=): the post opens with
  // the question, as the website's NewThreadPage writes it, and is not
  // itself a question by default.
  const about = Number(where.question ?? 0);
  const video = Number(where.video ?? 0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState([about > 0 ? `{{question ${about}}}\n\n` : "", video > 0 ? `{{video ${video}}}\n\n` : ""].join(""));
  const [question, setQuestion] = useState(about === 0);
  const qc = useQueryClient();
  // The forum's limits (the post's length) and, in a group, its members,
  // whom an @ may mean (the group's page has asked already).
  const me = useQuery({ queryKey: ["forums", "me"], queryFn: () => api.get("/api/v1/forums/me"), staleTime: 30_000 });
  const g = useQuery({ queryKey: ["forums", "group", group], queryFn: () => api.get("/api/v1/forums/groups/{id}", { params: { id: group } }), enabled: group > 0 });
  const people = (g.data?.member_list ?? []).filter((m) => m.status === "active").map((m) => ({ handle: m.handle, name: m.name }));
  const issues = postProblems({ title, body }, me.data?.limits.post_max_chars ?? 0, true);
  const toast = useToast();
  const b = useBrand();
  const post = useMutation({
    mutationFn: () => {
      const thread = { title: title.trim(), body: body.trim(), is_question: question };
      return group
        ? api.post("/api/v1/forums/groups/{id}/threads", thread, { params: { id: group } })
        : api.post("/api/v1/forums/boards/{slug}/threads", thread, { params: { slug: board } });
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["forums"] });
      if (r.hidden) toast("Hidden for now: our checker thinks it breaks the forum's rules. A moderator will look at it.");
      else if (r.held) toast("Thanks. Your post is waiting for a moderator before others see it.");
      showSupport(r.support);
      router.replace(`/forums/thread/${r.thread_id}`);
    },
  });
  return (
    <Screen title="New thread">
      {me.data?.ban ? (
        <View style={{ paddingHorizontal: gutter }} testID="new-banned">
          <Note tone="warn" text={`You cannot post for now. ${me.data.ban.reason}`} />
        </View>
      ) : (
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        {post.error ? <ErrorBox message={post.error.message} /> : null}
        <Text style={text.label}>Title</Text>
        <TextInput value={title} onChangeText={setTitle} style={st.input} placeholder="What is it about?" placeholderTextColor={colors.subtle} maxLength={200} />
        <Text style={text.label}>Your post</Text>
        <ForumComposer value={body} onChange={setBody} people={people} placeholder="Write it out. Maths goes in dollars: $x^2$." testID="new-body" />
        <View style={st.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "600" }}>This is a question</Text>
            <Text style={text.small}>You can mark the answer that helped.</Text>
          </View>
          <Switch value={question} onValueChange={setQuestion} trackColor={{ true: b.primary }} />
        </View>
        {me.data?.limits.new_account ? <Text style={text.small} testID="new-account-note">{newAccountNote(me.data.limits.max_links)}</Text> : null}
        <Button kind="primary" label="Post" icon="send" busy={post.isPending} disabled={issues.length > 0} onPress={() => post.mutate()} />
      </View>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 50, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
}));
