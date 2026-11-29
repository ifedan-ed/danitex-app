// One application as its candidate reads it (web/src/programmes/public/
// Mine.tsx): where it stands in plain words, the documents asked for (each
// with where it stands, sent from here as a photo from the library or a
// PDF), and for a scholar the year's renewal. Shown on the programme's
// screen to the account the application was made from, signed in, the one
// way to it: every candidate registers from their own account (the owner,
// 2026-11-16).
import { StyleSheet, Text, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";

import { Badge, Button, Card, Note, SectionTitle, useToast, useText } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";
import { fileProblem } from "@/features/school/fileRules";
import { pickFile, type PickWay } from "@/features/school/files";
import { fileForm } from "@/lib/uploadFile";
import { windowText, type MyApplication, type WantedDocument } from "@/features/scholarships/rules";

/** Sends one document's form (the file in it) as the kind asked for, for
 * the application or an open renewal, and answers the page as it stands. */
export type Upload = (form: FormData, kind: string, renewal?: number) => Promise<MyApplication>;

const docStatus: Record<string, { label: string; tone: "neutral" | "warn" | "ok" | "danger" }> = {
  not_sent: { label: "Not sent", tone: "neutral" }, waiting: { label: "Sent, waiting to be checked", tone: "warn" },
  checked: { label: "Checked", tone: "ok" }, sent_back: { label: "Sent back", tone: "danger" },
};

const renewalStatus: Record<string, { label: string; tone: "neutral" | "info" | "ok" | "danger" }> = {
  pending: { label: "Waiting for your documents", tone: "neutral" }, submitted: { label: "Sent: a person is reviewing it", tone: "info" },
  continued: { label: "Continued", tone: "ok" }, stopped: { label: "Stopped", tone: "danger" },
};

export function Mine({ m, org, programme, upload, onChange }: { m: MyApplication; org: string; programme: string; upload: Upload; onChange: (m: MyApplication) => void }) {
  const st = useSt();
  const tx = useText();
  const tone = m.stage === "not_selected" ? "warn" : m.winner || (m.may_sit && m.selection) ? "ok" : "info";
  // Offered for every online paper this candidate may sit; the website's
  // page says it only for one by invitation, though its list of
  // applications offers the exam for both.
  const sitOnline = m.may_sit && !m.submitted && !m.winner && m.mode === "online";
  const sitPaper = m.may_sit && m.selection && !m.submitted && !m.winner && m.mode !== "online";
  const lines: string[] = [];
  if (m.stage === "not_selected") lines.push("Thank you for applying. We wish you every success, and hope you will apply again.");
  if (sitOnline) lines.push(`Sit it on screen ${windowText(m.sits_from, m.sits_until).replace(/^Sit it /, "").replace(/\.$/, "")}, with your reference and the PIN from your ${m.selection ? "invitation" : "registration"}.`);
  if (sitPaper) lines.push(`On paper${m.centre ? ` at ${m.centre}` : ""}${m.sits_from ? `, ${new Date(m.sits_from).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })}` : ""}. Bring your reference.`);
  if (m.submitted && !m.winner) lines.push("You have sat the exam. The organisers will write when the results are out.");
  if (m.stage === "applied" && m.selection) lines.push("Reviewers are reading the applications. Those chosen are invited by email.");
  return (
    <>
      <SectionTitle title="Where it stands" />
      <Card style={[st.card, { gap: 10 }]}>
        <Note tone={tone} text={[m.standing, ...lines].join("\n\n")} />
        <Text style={tx.small}>{`Reference ${m.reference} · ${m.programme}`}</Text>
        {sitOnline ? <Button kind="primary" icon="clipboard" label="Sit the exam" onPress={() => router.push({ pathname: "/scholarships/sit", params: { reference: m.reference } } as never)} /> : null}
        {m.winner ? <Button kind="outline" icon="award" label="See the winners" onPress={() => router.push(`/scholarships/${org}/${programme}/winners` as never)} /> : null}
      </Card>
      {(m.wanted ?? []).length > 0 ? (
        <>
          <SectionTitle title="Your documents" />
          <Card style={st.card}>
            <Text style={tx.small}>A PDF or a photograph, up to 8 MB each. A person checks every one.</Text>
            {(m.wanted ?? []).map((w) => <DocRow key={w.name} w={w} upload={upload} onSent={onChange} />)}
          </Card>
        </>
      ) : null}
      {(m.renewals ?? []).map((r) => {
        const s = renewalStatus[r.status] ?? { label: r.status, tone: "neutral" as const };
        const open = r.open && r.status !== "continued" && r.status !== "stopped";
        return (
          <View key={r.id}>
            <SectionTitle title={`Renewal ${r.title}`} />
            <Card style={[st.card, { gap: 8 }]}>
              <Badge tone={s.tone} label={s.label} />
              <Text style={tx.small}>{[r.due_on ? `Due by ${new Date(`${r.due_on}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : "", r.exam ? "There is an exam too: the organisers say when" : ""].filter(Boolean).join(" · ")}</Text>
              {r.note ? <Note tone={r.status === "stopped" ? "warn" : "ok"} text={`From the organisers: ${r.note}`} /> : null}
              {(r.wanted ?? []).map((w) => <DocRow key={w.name} w={w} upload={upload} renewal={open ? r.id : undefined} readOnly={!open} onSent={onChange} />)}
            </Card>
          </View>
        );
      })}
    </>
  );
}

function DocRow({ w, upload, renewal, readOnly, onSent }: {
  w: WantedDocument; upload: Upload; renewal?: number; readOnly?: boolean; onSent: (m: MyApplication) => void;
}) {
  const st = useSt();
  const tx = useText();
  const toast = useToast();
  const s = docStatus[w.status] ?? { label: w.status, tone: "neutral" as const };
  const canSend = !readOnly && (w.status === "not_sent" || w.status === "sent_back");
  const up = useMutation({
    mutationFn: async (way: PickWay) => {
      const f = await pickFile(way, w.name.replace(/[^\w-]+/g, "-").toLowerCase() || "document");
      if (!f) return null;
      const problem = fileProblem(f, 0);
      if (problem) throw new Error(problem);
      return upload(await fileForm(f), w.name, renewal);
    },
    onSuccess: (m) => { if (m) { onSent(m); toast("Sent. A person checks it."); } },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <View style={st.doc}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text style={st.docName}>{w.name}{!w.required ? <Text style={tx.small}>{"  (if you have it)"}</Text> : null}</Text>
        <Badge tone={s.tone} label={s.label} />
      </View>
      {w.status === "sent_back" && w.note ? <Text style={st.back}>{`Sent back: ${w.note}`}</Text> : null}
      {canSend ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button small icon="upload" label="A photo" busy={up.isPending && up.variables === "library"} disabled={up.isPending} onPress={() => up.mutate("library")} style={{ flex: 1 }} />
          <Button small icon="doc" label="A PDF" busy={up.isPending && up.variables === "pdf"} disabled={up.isPending} onPress={() => up.mutate("pdf")} style={{ flex: 1 }} />
        </View>
      ) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  card: { marginHorizontal: gutter },
  doc: { gap: 8, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, marginTop: 8 },
  docName: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  back: { color: colors.dangerFg, fontSize: 13.5 },
}));
