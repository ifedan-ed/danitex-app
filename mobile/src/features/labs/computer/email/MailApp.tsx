// The mail program on a phone (web/src/complabs/email/MailApp.tsx), on the
// website's mailbox (mail.ts). A phone's mail app shows one thing at a
// time, so this one does: the folder's list, or the message being read,
// or the message being written, with a way back to the list.
//
// A link is tapped to follow it and pressed and held to see where it
// really goes, as on a phone's own mail app; the destination is shown in
// a bar under the message, where a desktop shows it on pointing. `coach`
// (Learn and Practise) says after a report, a followed link or an opened
// file whether the message was phishing; the mastery check says only
// what happened.
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { makeStyles, palettes, SchemeProvider, useColors } from "@/lib/theme";
import { LabDialog } from "../Dialog";
import { FileIcon } from "../files/FileIcon";
import { Callout } from "../LabFrame";
import {
  attach, compose, detach, discard, edit, folderName, folders, follow, inFolder, markRead, messageOf, notSpam, openAttachment, openDraft, paragraphsOf, partsOf, plain,
  remove, report, respond, restore, risky, saveDraft, send, signOrder, signs, sizeOf, unread, wrongSigns,
  type Done, type FolderId, type Mailbox, type Message, type Place, type Reply, type Sign,
} from "./mail";

const folderIcon: Record<FolderId, IconName> = { inbox: "mail", sent: "send", drafts: "doc", spam: "shield", trash: "trash" };
const places: readonly Place[] = ["Desktop", "Documents", "Downloads", "Pictures"];
const listedAs = (m: Message) => (m.kind === "in" ? m.from.name : `To: ${[...m.to, ...m.cc, ...m.bcc].join(", ") || "(no one yet)"}`);

/** The window, light in both schemes: the app's buttons, notes and dialogs
 * inside it are drawn light too, as parts of the program. */
export function MailApp(props: { mb: Mailbox; onChange: (next: Mailbox) => void; locked?: boolean; coach?: boolean }) {
  return <SchemeProvider scheme="light"><MailWindow {...props} /></SchemeProvider>;
}

function MailWindow({ mb, onChange, locked, coach }: { mb: Mailbox; onChange: (next: Mailbox) => void; locked?: boolean; coach?: boolean }) {
  const [folder, setFolder] = useState<FolderId>("inbox");
  const [open, setOpen] = useState<number | null>(null);
  const [said, setSaidAs] = useState({ text: "", bad: false });
  const setSaid = (text: string, bad = false) => setSaidAs({ text, bad });
  const [note, setNote] = useState<{ id: number; text: string } | null>(null);
  const [goes, setGoes] = useState<string | null>(null);
  const [reporting, setReporting] = useState<number | null>(null);
  const [purging, setPurging] = useState<number | null>(null);

  const act = (r: Done, says = "") => {
    if (locked) return false;
    if (!r.ok) { setSaid(r.why, true); return false; }
    setSaid(says);
    onChange(r.mb);
    return true;
  };
  const reading = open !== null ? messageOf(mb, open) : undefined;
  const list = inFolder(mb, folder);
  const show = (m: Message) => {
    // A draft opens to be written in, as a phone's mail app does.
    if (m.kind === "draft") { if (!locked) act(openDraft(mb, m.id)); return; }
    setOpen(m.id); setNote(null); setGoes(null);
    if (!locked) onChange(markRead(mb, m.id));
  };

  return (
    <View style={st.app} testID="mail-app">
      <View style={st.top}>
        <Button small kind="primary" icon="edit" label="Compose" disabled={locked} onPress={() => act(compose(mb))} testID="mail-compose" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.folders}>
          {folders.map((f) => {
            const n = f.id === "inbox" ? unread(mb, "inbox") : f.id === "drafts" || f.id === "spam" ? inFolder(mb, f.id).length : 0;
            const on = folder === f.id;
            return (
              <Pressable key={f.id} onPress={() => { tap(); setFolder(f.id); setOpen(null); setSaid(""); }} style={[st.folder, on && st.folderOn]}
                accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${f.name}${n ? `, ${n}` : ""}`} testID={`folder-${f.id}`}>
                <Icon name={folderIcon[f.id]} size={16} color={on ? colors.primary : colors.muted} />
                <Text style={[st.folderText, on && { color: colors.primary }]}>{f.name}</Text>
                {n > 0 ? <Text style={st.count}>{n}</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {mb.compose ? (
        <ComposeView mb={mb} onChange={onChange} locked={locked} act={act} refused={said.bad ? said.text : ""} clear={() => setSaid("")} onClosed={(f) => { if (f) setFolder(f); setOpen(null); }} />
      ) : reading ? (
        <Reader m={reading} locked={locked} coach={coach} note={note?.id === reading.id ? note.text : null} folder={folder}
          onBack={() => { setOpen(null); setGoes(null); }}
          onAnswer={(kind) => act(respond(mb, reading.id, kind))}
          onReport={() => { setSaid(""); setReporting(reading.id); }}
          onNotSpam={() => act(notSpam(mb, reading.id), "Moved back to the Inbox.")}
          onRestore={() => act(restore(mb, reading.id), `Restored to ${folderName(reading.was ?? "inbox")}.`)}
          onDelete={() => (reading.folder === "trash" ? setPurging(reading.id) : act(remove(mb, reading.id), "Moved to Trash."))}
          onEditDraft={() => { if (act(openDraft(mb, reading.id))) setOpen(null); }}
          onLink={(href) => {
            if (locked) return;
            if (reading.kind === "in") onChange(follow(mb, reading.id));
            setNote({ id: reading.id, text: `You followed the link. The page at ${href} would now be open.` });
          }}
          onFile={(name) => {
            if (locked) return;
            if (reading.kind === "in") onChange(openAttachment(mb, reading.id));
            setNote({ id: reading.id, text: risky(name) ? `You opened ${name}. It ran.` : `You opened ${name}.` });
          }}
          onHold={setGoes} />
      ) : (
        <View accessibilityLabel={folderName(folder)}>
          {list.length === 0 ? <Text style={st.empty}>No messages in {folderName(folder)}</Text> : list.map((m, i) => (
            <Pressable key={m.id} onPress={() => { tap(); show(m); }} style={({ pressed }) => [st.item, i > 0 && st.itemLine, pressed && { backgroundColor: colors.pressed }]}
              accessibilityRole="button" testID={`msg-${m.id}`}
              accessibilityLabel={`${listedAs(m)}, ${m.subject || "(no subject)"}${m.attachments.length ? ", with an attachment" : ""}${m.read ? "" : ", unread"}`}>
              {!m.read ? <View style={st.dot} /> : null}
              <View style={{ flex: 1, gap: 2 }}>
                <View style={st.itemTop}>
                  <Text style={[st.who, !m.read && st.strong]} numberOfLines={1}>{listedAs(m)}</Text>
                  <Text style={st.when}>{m.date}</Text>
                </View>
                <Text style={[st.subj, !m.read && st.strong]} numberOfLines={1}>{m.attachments.length ? "📎 " : ""}{m.subject || "(no subject)"}</Text>
                <Text style={st.peek} numberOfLines={1}>{plain(m.body).replace(/\s+/g, " ").trim()}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {goes ? <Text style={st.goes} testID="mail-goes" accessibilityLabel={`Goes to ${goes}`}>{`Goes to: ${goes}`}</Text> : null}
      {said.text && !(mb.compose && said.bad) ? <Text style={[st.said, said.bad && st.saidBad]} testID="mail-said">{said.text}</Text> : null}
      {reporting !== null ? (
        <ReportSheet m={messageOf(mb, reporting)} onClose={() => setReporting(null)} onReport={(seen) => {
          const r = report(mb, reporting, seen);
          if (!r.ok) return r.why;
          act(r, "Reported as phishing and moved to Spam.");
          setReporting(null);
          return null;
        }} />
      ) : null}
      {purging !== null ? (
        <LabDialog title="Delete this message for good?" description="It cannot be got back." confirmLabel="Delete for good" onCancel={() => setPurging(null)}
          onConfirm={() => { act(remove(mb, purging), "Deleted for good."); setPurging(null); setOpen(null); }}>{null}</LabDialog>
      ) : null}
    </View>
  );
}

function Reader({ m, locked, coach, note, folder, onBack, onAnswer, onReport, onNotSpam, onRestore, onDelete, onEditDraft, onLink, onFile, onHold }: {
  m: Message; locked?: boolean; coach?: boolean; note: string | null; folder: FolderId;
  onBack: () => void; onAnswer: (k: Reply) => void; onReport: () => void; onNotSpam: () => void; onRestore: () => void; onDelete: () => void; onEditDraft: () => void;
  onLink: (href: string) => void; onFile: (name: string) => void; onHold: (href: string) => void;
}) {
  const ts = useSt();
  const fromMe = m.kind !== "in";
  let link = 0;
  return (
    <View style={st.read}>
      <View style={st.tools}>
        <Button small icon="left" label={folderName(folder)} onPress={onBack} testID="mail-back" />
        {m.kind === "draft" ? <Button small icon="edit" label="Edit draft" disabled={locked} onPress={onEditDraft} testID="mail-editdraft" /> : (
          <>
            <Button small label="Reply" disabled={locked} onPress={() => onAnswer("reply")} testID="mail-reply" />
            <Button small label="Reply all" disabled={locked} onPress={() => onAnswer("all")} testID="mail-replyall" />
            <Button small icon="right" label="Forward" disabled={locked} onPress={() => onAnswer("forward")} testID="mail-forward" />
          </>
        )}
        {m.kind === "in" && m.folder === "inbox" ? <Button small icon="flag" label="Report phishing" disabled={locked} onPress={onReport} testID="mail-report" /> : null}
        {m.folder === "spam" ? <Button small icon="reset" label="Not spam" disabled={locked} onPress={onNotSpam} testID="mail-notspam" /> : null}
        {m.folder === "trash" ? <Button small icon="reset" label="Restore" disabled={locked} onPress={onRestore} testID="mail-restore" /> : null}
        <Button small icon="trash" label={m.folder === "trash" ? "Delete for good" : "Delete"} disabled={locked} onPress={onDelete} testID="mail-delete" />
      </View>
      {coach ? <Coach m={m} /> : null}
      <Text style={st.title} accessibilityRole="header">{m.subject || "(no subject)"}</Text>
      <View style={{ gap: 3 }}>
        <Head k="From"><Text style={st.name}>{m.from.name}</Text>{" "}<Text style={st.addr} testID="mail-from">{`<${m.from.address}>`}</Text></Head>
        <Head k="To">{m.to.join(", ") || "(no one)"}</Head>
        {m.cc.length ? <Head k="Cc">{m.cc.join(", ")}</Head> : null}
        {/* Only the sender ever sees Bcc. */}
        {fromMe && m.bcc.length ? <Head k="Bcc">{m.bcc.join(", ")}</Head> : null}
        <Head k="Date">{m.date}</Head>
        {m.folder === "spam" && m.reported ? <Head k="Reported">{m.reported.map((s) => signs[s].name).join("; ")}</Head> : null}
      </View>
      {m.attachments.length ? (
        <View style={st.files}>
          {m.attachments.map((a) => (
            <Pressable key={a.doc} disabled={locked} onPress={() => { tap(); onFile(a.name); }} style={st.file} accessibilityRole="button" accessibilityLabel={`Open ${a.name}, ${sizeOf(a.kb)}`} testID={`att-${a.doc}`}>
              <FileIcon item={{ kind: "file", name: a.name }} size={26} /><Text style={st.fname}>{a.name}</Text><Text style={st.fsize}>{sizeOf(a.kb)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ gap: 10 }}>
        {paragraphsOf(m.body).map((para, i) => (
          <Text key={i} style={st.text}>
            {partsOf(para).map((part, j) => {
              if (!("href" in part)) return part.text;
              const n = link++;
              return (
                <Text key={j} style={st.link} accessibilityRole="link" testID={`link-${n}`} suppressHighlighting
                  onPress={() => { if (!locked) onLink(part.href); }} onLongPress={() => onHold(part.href)}>{part.text}</Text>
              );
            })}
          </Text>
        ))}
      </View>
      {note ? (
        <Callout title={note}>{coach ? <Text style={ts.muted}>{consequence(m)}</Text> : undefined}</Callout>
      ) : null}
    </View>
  );
}

function Head({ k, children }: { k: string; children: ReactNode }) {
  return (
    <View style={st.head}>
      <Text style={st.headK}>{k}</Text>
      <Text style={st.headV}>{children}</Text>
    </View>
  );
}

function Coach({ m }: { m: Message }) {
  const t = m.truth;
  if (!t || m.folder !== "spam" || !m.reported) return null;
  if (!t.phishing) return <Callout tone="danger" title="This one is real.">{`${t.why} Choose Not spam to put it back in the Inbox.`}</Callout>;
  const wrong = wrongSigns(m);
  if (wrong.length) return <Callout tone="warning" title={`It is phishing, but it does not show: ${wrong.map((s) => signs[s].name.toLowerCase()).join("; ")}.`}>{`${t.why} Choose Not spam and report it again with the signs it shows.`}</Callout>;
  return <Callout tone="success" title="Right: it is phishing.">{t.why}</Callout>;
}

function consequence(m: Message): string {
  if (!m.truth?.phishing) return "That was safe: the message is real.";
  return `That message is phishing. ${m.attachments.some((a) => risky(a.name)) ? "A program from it now runs on this phone: it could lock your files for a ransom or record what you type." : "The page is made to look like the real one: whatever you type into it goes to the sender."} Report phishing; never tap.`;
}

function ComposeView({ mb, onChange, locked, act, refused, clear, onClosed }: {
  mb: Mailbox; onChange: (n: Mailbox) => void; locked?: boolean; act: (r: Done, says?: string) => boolean; refused: string; clear: () => void; onClosed: (f?: FolderId) => void;
}) {
  const c = mb.compose;
  const [picking, setPicking] = useState(false);
  const [ask, setAsk] = useState<string[] | null>(null);
  if (!c) return null;
  const title = c.of?.kind === "forward" ? "Forward" : c.of ? (c.of.kind === "all" ? "Reply all" : "Reply") : c.draft !== undefined ? "Draft" : "New message";
  const field = (name: "to" | "cc" | "bcc" | "subject", label: string) => (
    <View style={st.field}>
      <Text style={st.fieldK}>{label}</Text>
      <TextInput value={c[name]} editable={!locked} onChangeText={(v) => { setAsk(null); onChange(edit(mb, { [name]: v })); }} accessibilityLabel={label} testID={`field-${name}`}
        autoCapitalize={name === "subject" ? "sentences" : "none"} autoCorrect={name === "subject"} keyboardType={name === "subject" ? "default" : "email-address"}
        style={st.fieldInput} placeholderTextColor={colors.subtle} />
    </View>
  );
  const sendIt = (anyway: boolean) => {
    if (locked) return;
    const r = send(mb, anyway);
    if (!r.ok && "ask" in r) { clear(); setAsk(r.ask); return; }
    setAsk(null);
    if (act(r, "Sent. It is in Sent.")) onClosed();
  };
  return (
    <View style={st.read} accessibilityLabel={title}>
      <Text style={st.title} accessibilityRole="header">{title}</Text>
      <View style={st.fields}>
        <View style={st.field}><Text style={st.fieldK}>From</Text><Text style={[st.fieldInput, { color: colors.muted, paddingVertical: 12 }]}>{mb.me.address}</Text></View>
        {field("to", "To")}
        {field("cc", "Cc")}
        {field("bcc", "Bcc")}
        {field("subject", "Subject")}
      </View>
      <View style={st.files}>
        {c.attachments.map((a) => (
          <View key={a.doc} style={st.file}>
            <FileIcon item={{ kind: "file", name: a.name }} size={26} /><Text style={st.fname}>{a.name}</Text><Text style={st.fsize}>{sizeOf(a.kb)}</Text>
            <Pressable onPress={() => onChange(detach(mb, a.doc))} disabled={locked} accessibilityRole="button" accessibilityLabel={`Remove ${a.name}`} testID={`remove-${a.doc}`} hitSlop={8}>
              <Icon name="x" size={16} color={colors.muted} />
            </Pressable>
          </View>
        ))}
        <Button small icon="upload" label="Attach a file" disabled={locked} onPress={() => setPicking(true)} testID="mail-attach" />
      </View>
      <TextInput value={c.body} editable={!locked} multiline onChangeText={(v) => { setAsk(null); onChange(edit(mb, { body: v })); }} accessibilityLabel="Message" testID="field-body"
        style={st.body} textAlignVertical="top" placeholderTextColor={colors.subtle} />
      {refused ? <Callout tone="danger" title="Not done">{refused}</Callout> : null}
      {ask ? (
        <Callout tone="warning" title="Send it anyway?">
          <Text style={st.muted}>{ask.join(" ")}</Text>
          <View style={st.tools}>
            <Button small label="Go back to it" onPress={() => setAsk(null)} testID="go-back" />
            <Button small kind="primary" label="Send anyway" onPress={() => sendIt(true)} testID="send-anyway" />
          </View>
        </Callout>
      ) : null}
      <View style={st.tools}>
        <Button kind="primary" icon="send" label="Send" disabled={locked} onPress={() => sendIt(false)} testID="mail-send" />
        <Button icon="download" label="Save draft" disabled={locked} onPress={() => { if (act(saveDraft(mb), "Saved in Drafts.")) onClosed("drafts"); }} testID="mail-draft" />
        <Button icon="trash" label="Discard" disabled={locked} onPress={() => { if (locked) return; clear(); onChange(discard(mb)); onClosed(); }} testID="mail-discard" />
      </View>
      {picking ? (
        <LabDialog title="Attach a file" confirmLabel="Close" onCancel={() => setPicking(false)} onConfirm={() => setPicking(false)}>
          {places.map((place) => (
            <View key={place} style={{ gap: 6 }}>
              <Text style={st.place}>{place}</Text>
              {mb.files.filter((f) => f.place === place).map((f) => (
                <Pressable key={f.doc} onPress={() => { tap(); setPicking(false); act(attach(mb, f.doc), `${f.name} is attached.`); }} style={st.file}
                  accessibilityRole="button" accessibilityLabel={`${f.name}, ${sizeOf(f.kb)}`} testID={`file-${f.doc}`}>
                  <FileIcon item={{ kind: "file", name: f.name }} size={26} /><Text style={st.fname}>{f.name}</Text><Text style={st.fsize}>{sizeOf(f.kb)}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </LabDialog>
      ) : null}
    </View>
  );
}

function ReportSheet({ m, onClose, onReport }: { m: Message | undefined; onClose: () => void; onReport: (seen: Sign[]) => string | null }) {
  const [seen, setSeen] = useState<Sign[]>([]);
  const [why, setWhy] = useState<string | null>(null);
  const ts = useSt();
  const colors = useColors();
  return (
    <LabDialog title="Report phishing" description={m ? `"${m.subject}". Tick the signs you saw.` : undefined} confirmLabel="Report" onCancel={onClose} onConfirm={() => setWhy(onReport(seen))} testID="report-sheet">
      {signOrder.map((s) => {
        const on = seen.includes(s);
        return (
          <Pressable key={s} onPress={() => { tap(); setWhy(null); setSeen(on ? seen.filter((x) => x !== s) : [...seen, s]); }} style={[ts.sign, on && ts.signOn]}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={signs[s].name} testID={`sign-${s}`}>
            <Icon name={on ? "tickFill" : "tick"} size={20} color={on ? colors.primary : colors.subtle} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={ts.signName}>{signs[s].name}</Text>
              <Text style={ts.muted}>{signs[s].says}</Text>
            </View>
          </Pressable>
        );
      })}
      {why ? <Text style={ts.why} accessibilityRole="alert" testID="report-why">{why}</Text> : null}
    </LabDialog>
  );
}

// The mail program is a pretend program: its window keeps a real mail
// program's light look in both schemes, so it is drawn in the light palette
// and its sheet stays module-level.
const colors = palettes.light;
const st = StyleSheet.create({
  app: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, backgroundColor: colors.card, overflow: "hidden" },
  top: { gap: 8, padding: 10, backgroundColor: colors.well, borderBottomWidth: 1, borderBottomColor: colors.border },
  folders: { gap: 6 },
  folder: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  folderOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  folderText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  count: { minWidth: 20, paddingHorizontal: 6, borderRadius: 10, overflow: "hidden", backgroundColor: colors.primary, color: colors.primaryFg, fontSize: 12, fontWeight: "800", textAlign: "center" },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingHorizontal: 12, paddingVertical: 11, minHeight: 64 },
  itemLine: { borderTopWidth: 1, borderTopColor: colors.border },
  itemTop: { flexDirection: "row", gap: 8, alignItems: "baseline" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 7 },
  who: { flex: 1, color: colors.text, fontSize: 15.5 },
  when: { color: colors.subtle, fontSize: 12.5 },
  subj: { color: colors.text, fontSize: 14.5 },
  peek: { color: colors.subtle, fontSize: 13.5 },
  strong: { fontWeight: "800" },
  empty: { padding: 20, color: colors.subtle, fontSize: 15 },
  read: { padding: 12, gap: 12 },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: "800", lineHeight: 24 },
  head: { flexDirection: "row", gap: 8 },
  headK: { width: 64, color: colors.subtle, fontSize: 13.5, fontWeight: "600" },
  headV: { flex: 1, color: colors.text, fontSize: 13.5, lineHeight: 19 },
  name: { fontWeight: "700" },
  // The real address in a monospace face, where an I and an l can be told apart.
  addr: { fontFamily: "monospace", color: colors.muted },
  files: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  file: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.card, maxWidth: "100%" },
  fname: { flexShrink: 1, color: colors.text, fontSize: 14, fontFamily: "monospace" },
  fsize: { color: colors.subtle, fontSize: 12.5 },
  text: { color: colors.text, fontSize: 15.5, lineHeight: 22 },
  link: { color: colors.info, textDecorationLine: "underline" },
  goes: { marginHorizontal: 12, marginBottom: 8, padding: 10, borderRadius: 10, backgroundColor: colors.well, color: colors.text, fontFamily: "monospace", fontSize: 13.5 },
  said: { marginHorizontal: 12, marginBottom: 10, color: colors.muted, fontSize: 14 },
  saidBad: { color: colors.dangerFg, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  fields: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: "hidden" },
  field: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: colors.border, marginTop: -1 },
  fieldK: { width: 56, color: colors.subtle, fontSize: 14, fontWeight: "600" },
  fieldInput: { flex: 1, minHeight: 46, fontSize: 16, color: colors.text },
  body: { minHeight: 150, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10, fontSize: 16, lineHeight: 22, color: colors.text },
  place: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
});

// The report sheet (it opens in a lab dialog) and the coaching note's words
// (in a Callout) take the scheme passed down, as those do: light, since the
// window is drawn under a light scheme.
const useSt = makeStyles((colors) => ({
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  sign: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 10, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border },
  signOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  signName: { color: colors.text, fontSize: 15, fontWeight: "700" },
  why: { color: colors.dangerFg, fontSize: 14, fontWeight: "700" },
}));
