// A thread (the website's /forums/t/:id, web/src/forum/ThreadPage.tsx): its
// posts with maths and pictures, votes (one tap up, again to take it back),
// and the accepted answer marked, which the asker may choose, change or take
// back under any reply (Accept answer, Unaccept). Quote under a post puts it
// over the reply box, and the reply is sent quoting it (quote_post_id).
// Opened from a notification (?post=), the page holding that post opens and
// scrolls to it.
//
// The reply box at the bottom is the forum's writing box (features/learn
// ForumComposer: a picture, a video or GIF, the maths keys, Preview, and
// @mentions of the thread's writers), where the thread may be replied to
// (rights.reply; its note says why not). A post's {{question N}},
// {{reading N}} and {{video N}} lines show as cards, as on the website
// (features/learn/PostBody). Each post's "…" edits or deletes your own,
// shows the earlier versions of an edited one to its author, and reports
// anybody else's or blocks its writer (features/learn/ForumParts). A
// writer's name opens their profile. A muted person's posts are folded away
// with a line to show each; a blocked person's replies are not sent by the
// server at all, and a thread they started, opened from a link, has a line
// in place of its opening post. Moderating stays on the website.
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ForumPost, ForumThread } from "@/api/learn";
import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { KeyboardRoom } from "@/components/KeyboardRoom";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, ErrorBox, Loading, Note, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { plainMath, plainTitle } from "@/features/shared/plainMath";
import { when } from "@/features/shared/when";
import { PostActions, showSupport } from "@/features/learn/ForumParts";
import { PostBody } from "@/features/learn/PostBody";
import { ForumComposer } from "@/features/learn/ForumComposer";
import { postProblems, quoteLine } from "@/features/learn/compose";

export default function Thread() {
  const params = useLocalSearchParams<{ id: string; post?: string }>();
  const id = Number(params.id);
  const target = Number(params.post ?? 0);
  // null until a page is chosen: the first load asks for the page holding
  // the post a notification named (or the first).
  const [page, setPage] = useState<number | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const insets = useSafeAreaInsets();
  const thread = useQuery({
    queryKey: ["forums", "thread", id, page ?? (target ? `post-${target}` : 1)],
    queryFn: () => api.get("/api/v1/forums/threads/{id}", { params: { id }, query: page === null && target ? { post: target } : { page: page ?? 1 } }),
  });
  const [reply, setReply] = useState("");
  const [quote, setQuote] = useState<ForumPost | null>(null);
  const me = useQuery({ queryKey: ["forums", "me"], queryFn: () => api.get("/api/v1/forums/me"), staleTime: 30_000 });
  const t = thread.data;
  const current = t?.page ?? page ?? 1;
  const [land, setLand] = useState(target);
  const send = useMutation({
    mutationFn: () => api.post("/api/v1/forums/threads/{id}/posts", { body: reply.trim(), ...(quote ? { quote_post_id: quote.id } : {}) }, { params: { id } }),
    onSuccess: (r) => {
      setReply("");
      setQuote(null);
      if (r.hidden) toast("Hidden for now: our checker thinks it breaks the forum's rules. A moderator will look at it.");
      else if (r.held) toast("Thanks. Your reply is waiting for a moderator.");
      showSupport(r.support);
      if (r.page && r.page !== current) setPage(r.page);
      setLand(r.post_id);
      qc.invalidateQueries({ queryKey: ["forums", "thread", id] });
    },
    onError: (e: Error) => toast(e.message, { error: true }),
  });
  const pages = t ? Math.max(1, Math.ceil(t.total / Math.max(1, t.page_size))) : 1;
  // The thread's writers, whom an @ in the reply may mean.
  const people = useMemo(() => (t?.posts ?? []).filter((p) => p.state !== "blocked").map((p) => ({ handle: p.author.handle, name: p.author.name })), [t]);
  const tooLong = postProblems({ body: reply }, me.data?.limits.post_max_chars ?? 0, false).length > 0;
  const ready = reply.trim().length > 0 && !tooLong;
  return (
    <Screen title={t?.board?.name ?? t?.group?.name ?? "Thread"} scroll={false}>
      <KeyboardRoom>
        {thread.isPending ? <Loading /> : thread.error || !t ? <ErrorBox message={thread.error?.message ?? "This thread could not be opened."} onRetry={() => thread.refetch()} /> : (
          <ThreadBody t={t} page={current} pages={pages} setPage={(n) => { setLand(0); setPage(n); }} land={land} onQuote={setQuote} />
        )}
        {t ? (t.can.reply ? (
          <View style={[st.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <ForumComposer compact value={reply} onChange={setReply} people={people} cards={t} label="Your reply"
              placeholder={t.is_question && !t.answered ? "Explain the steps, not just the answer" : "Write a reply"} testID="reply-box"
              above={quote ? (
                <View style={[st.quoting, { borderLeftColor: b.primary }]} testID="quoting">
                  <Icon name="quote" size={16} color={b.primary} />
                  <Text style={[text.small, { flex: 1 }]} numberOfLines={2}>{`Quoting ${quote.author.name}: ${plainMath(quoteLine(quote.body))}`}</Text>
                  <Pressable onPress={() => setQuote(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Stop quoting" testID="quote-clear">
                    <Icon name="x" size={18} color={colors.muted} />
                  </Pressable>
                </View>
              ) : undefined}
              trailing={(
                <Pressable onPress={() => send.mutate()} disabled={!ready || send.isPending} accessibilityRole="button" accessibilityLabel="Send reply" testID="reply-send"
                  style={[st.round, { backgroundColor: ready ? b.primary : colors.pressed }]}>
                  <Icon name="send" size={19} color={ready ? b.onPrimary : colors.subtle} />
                </Pressable>
              )} />
          </View>
        ) : t.can.reply_note ? <Text style={[text.small, { padding: gutter, paddingBottom: Math.max(insets.bottom, 12), textAlign: "center" }]}>{t.can.reply_note}</Text> : null) : null}
      </KeyboardRoom>
    </Screen>
  );
}

function ThreadBody({ t, page, pages, setPage, land, onQuote }: {
  t: ForumThread; page: number; pages: number; setPage: (n: number) => void; land: number; onQuote: (p: ForumPost) => void;
}) {
  const st = useSt();
  const text = useText();
  const scroll = useRef<ScrollView>(null);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const qc = useQueryClient();
  const toast = useToast();
  // A notification's post, or the reply just sent: scrolled to once, when it is laid out.
  const landed = useRef(0);
  const placed = (pid: number, y: number) => {
    if (pid !== land || landed.current === land) return;
    landed.current = land;
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }));
  };
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [page]);
  const accept = async (p: ForumPost | null) => {
    try {
      if (p) await api.post("/api/v1/forums/threads/{id}/accept", undefined, { params: { id: t.id }, query: { post_id: p.id } });
      else await api.del("/api/v1/forums/threads/{id}/accept", { params: { id: t.id } });
      toast(p ? "Marked as the answer." : "No answer is marked now.");
      // The thread's mark, and the board's Answered badge.
      qc.invalidateQueries({ queryKey: ["forums"] });
    } catch (e) { toast((e as Error).message, { error: true }); }
  };
  return (
    <ScrollView ref={scroll} contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
      <Text style={[text.h2, { fontSize: 22 }]}>{plainTitle(t.title)}</Text>
      {/* The website's ThreadMarks and "Started by" line: who began it, when,
          and how many replies, which the first post alone does not say on
          a later page. */}
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }} testID="thread-marks">
        {t.pinned ? <Badge tone="warn" label="Pinned" /> : null}
        {t.is_question ? <Badge tone={t.answered ? "ok" : "info"} label={t.answered ? "Answered" : "Question"} /> : null}
        {t.locked ? <Badge label="Locked" /> : null}
        {t.hidden ? <Badge tone="danger" label="Hidden" /> : null}
      </View>
      <Text style={text.small} testID="thread-started">{`Started by ${t.author.name} · ${when(t.created_at)} · ${t.replies} repl${t.replies === 1 ? "y" : "ies"}`}</Text>
      {t.hidden ? <HiddenThread t={t} /> : null}
      {(t.posts ?? []).map((p) => (
        <View key={p.id} onLayout={(e) => placed(p.id, e.nativeEvent.layout.y)}>
          {p.muted === "mute" && !shown.has(p.id) ? (
            <View style={st.folded} testID={`post-muted-${p.id}`}>
              <Text style={[text.small, { flex: 1 }]}>{`You muted ${p.author.name}.`}</Text>
              <Button small label="Show this post" onPress={() => setShown(new Set(shown).add(p.id))} />
            </View>
          ) : <PostCard p={p} t={t} onQuote={onQuote} onAccept={accept} />}
        </View>
      ))}
      {pages > 1 ? (
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <Button small label="Earlier" icon="left" disabled={page <= 1} onPress={() => setPage(page - 1)} style={{ flex: 1 }} />
          <Text style={text.small}>{`${page} of ${pages}`}</Text>
          <Button small label="Later" disabled={page >= pages} onPress={() => setPage(page + 1)} style={{ flex: 1 }} />
        </View>
      ) : null}
    </ScrollView>
  );
}

/** A thread only its author and the moderators can see: why, as the
 * website's callout says it, whatever page of it is open. */
function HiddenThread({ t }: { t: ForumThread }) {
  const opening = (t.posts ?? []).find((p) => p.opening);
  const title = opening?.state === "held" ? "Waiting for a moderator" : "Hidden";
  const why = opening?.hidden_reason ? `${opening.hidden_reason} ` : "";
  return <Note tone="warn" text={`${title}. ${why}Only its author and the moderators can see this thread.`} />;
}

function PostCard({ p, t, onQuote, onAccept }: { p: ForumPost; t: ForumThread; onQuote: (p: ForumPost) => void; onAccept: (p: ForumPost | null) => void }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const qc = useQueryClient();
  const [score, setScore] = useState(p.score);
  const [voted, setVoted] = useState(p.voted);
  // The thread read again (a reply sent, an answer accepted) brings the
  // server's count; taken while drawing (React's way to follow new props),
  // not in an effect.
  const [server, setServer] = useState({ score: p.score, voted: p.voted });
  if (server.score !== p.score || server.voted !== p.voted) {
    setServer({ score: p.score, voted: p.voted });
    setScore(p.score); setVoted(p.voted);
  }
  const vote = async () => {
    // Shown at once; the server's count replaces it.
    const was = { score, voted };
    setVoted(!voted); setScore(score + (voted ? -1 : 1));
    try {
      const r = voted
        ? await api.del("/api/v1/forums/posts/{id}/vote", { params: { id: p.id } })
        : await api.post("/api/v1/forums/posts/{id}/vote", undefined, { params: { id: p.id } });
      setScore(r.score); setVoted(r.voted);
    } catch {
      setScore(was.score); setVoted(was.voted);
    }
    qc.invalidateQueries({ queryKey: ["forums", "board"] });
  };
  if (p.state === "deleted") return <Text style={[text.small, { fontStyle: "italic" }]}>This post was deleted.</Text>;
  if (p.state === "blocked") return <Text style={[text.small, { fontStyle: "italic" }]} testID="post-blocked">You blocked the person who started this thread, so their post is not shown. To undo it, open Account, then Blocked people.</Text>;
  const visible = p.state === "visible";
  const handle = p.author.handle;
  return (
    <Card style={[{ gap: 10 }, p.accepted && { borderColor: colors.okBd, borderWidth: 2 }]} testID={`post-${p.id}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable onPress={() => router.push(`/forums/person/${handle}`)} disabled={!handle} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}
          accessibilityRole={handle ? "link" : undefined} accessibilityLabel={handle ? `${p.author.name}'s profile` : undefined} testID={`post-author-${p.id}`}>
          <View style={[st.avatar, { backgroundColor: b.soft }]}><Text style={{ color: b.primary, fontWeight: "800" }}>{(p.author.name || "?").charAt(0).toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>{p.author.name}{p.author.team ? " · danitex" : ""}</Text>
            <Text style={text.small}>{`@${handle} · ${when(p.created_at)}${p.edited_at ? " · edited" : ""}`}</Text>
          </View>
        </Pressable>
        {p.accepted ? <Badge tone="ok" label="Accepted answer" /> : null}
        <PostActions p={p} threadId={t.id} title={t.title} history={!!p.edited_at && (p.mine || t.can.moderate)} />
      </View>
      {p.quote ? (
        <View style={[st.quote, { borderLeftColor: b.primary }]}>
          {/* No name comes with a quote of someone the reader blocked. */}
          <Text style={text.small}>{p.quote.gone ? "That post is no longer shown." : `${p.quote.author ? `${p.quote.author}: ` : ""}${plainMath(quoteLine(p.quote.excerpt, 300))}`}</Text>
        </View>
      ) : null}
      {p.state === "held" ? <Text style={text.small}>{p.hidden_reason || "Waiting for a moderator."}</Text> : null}
      {p.state === "hidden" ? <Text style={text.small}>{p.hidden_reason?.startsWith("Hidden automatically") ? p.hidden_reason : `Hidden by a moderator${p.hidden_reason ? `: ${p.hidden_reason}` : "."}`}</Text> : null}
      {p.body ? <PostBody body={p.body} cards={t} /> : null}
      {visible ? (
        <View style={st.foot}>
          <Pressable onPress={vote} disabled={p.mine} accessibilityRole="button" accessibilityLabel={voted ? "Take back your vote" : "Vote up"} style={st.act} hitSlop={6}>
            <Icon name="up" size={18} color={voted ? b.primary : colors.muted} />
            <Text style={{ color: voted ? b.primary : colors.muted, fontWeight: "700" }}>{score}</Text>
          </Pressable>
          {t.can.reply ? (
            <Pressable onPress={() => onQuote(p)} accessibilityRole="button" accessibilityLabel={`Quote ${p.author.name}`} style={st.act} hitSlop={6} testID={`post-quote-${p.id}`}>
              <Icon name="quote" size={17} color={colors.muted} />
              <Text style={st.actText}>Quote</Text>
            </Pressable>
          ) : null}
          {t.can.accept && !p.opening ? (
            <Pressable onPress={() => onAccept(p.accepted ? null : p)} accessibilityRole="button" style={st.act} hitSlop={6} testID={`post-accept-${p.id}`}>
              <Icon name={p.accepted ? "x" : "check"} size={17} color={p.accepted ? colors.muted : colors.ok} />
              <Text style={[st.actText, !p.accepted && { color: colors.ok }]}>{p.accepted ? "Unaccept" : "Accept answer"}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  quote: { borderLeftWidth: 3, paddingLeft: 10, paddingVertical: 4, backgroundColor: colors.well, borderRadius: 6 },
  quoting: { flexDirection: "row", alignItems: "center", gap: 8, borderLeftWidth: 3, paddingLeft: 10, paddingVertical: 6, paddingRight: 4, backgroundColor: colors.well, borderRadius: 6 },
  folded: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.well },
  foot: { flexDirection: "row", alignItems: "center", gap: 18, flexWrap: "wrap" },
  act: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32 },
  actText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  composer: { paddingHorizontal: 12, paddingTop: 8, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
}));
