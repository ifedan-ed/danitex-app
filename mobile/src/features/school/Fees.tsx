// School fees for parents (docs/fees.md): each child's invoices
// (GET /fees/mine), what is still owed, and each invoice (GET /fees/pay/{key})
// with its items, how to pay the school, the payments and their receipts,
// and Send proof of payment: a photo of the bank slip or the transfer's
// screenshot (POST /fees/pay/{key}/proofs), which the bursar confirms.
// danitex takes no money: there is no Pay button, only the school's own
// instructions, copied with a tap.
import { useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";

import { api } from "@/api/client";
import type { FeeMine, PayerView } from "@/api/school";
import { Icon } from "@/components/Icon";
import { DatePicker } from "@/components/DatePicker";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Chip, Empty, ErrorBox, Group, Loading, Note, Row, SectionTitle, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { fileForm } from "@/lib/uploadFile";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { shortDate, today } from "./calendar";
import { accountNumbersIn, feeStatusLabel, feeStatusTone, isOverdue, koboFrom, methodLabel, naira, proofProblem, proofStatusLabel, totalOwed } from "./fees";
import { pickFile, type PickWay, type Picked } from "./files";
import { errText } from "./hooks";
import { openPdf } from "./pdf";

export function FeesList() {
  const st = useSt();
  const b = useBrand();
  const q = useQuery({ queryKey: ["school", "fees", "mine"], queryFn: () => api.get("/api/v1/fees/mine") });
  const list = q.data ?? [];
  const owed = totalOwed(list);
  const byChild = new Map<string, FeeMine[]>();
  for (const i of list) byChild.set(i.billed_name, [...(byChild.get(i.billed_name) ?? []), i]);
  return (
    <Screen title="School fees" refreshing={q.isRefetching} onRefresh={() => q.refetch()} testID="fees">
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && !list.length ? <Empty icon="money" title="No invoices" /> : null}
      {list.length ? (
        <View style={[st.owed, { backgroundColor: b.deep }]}>
          <Text style={st.owedLabel}>Still to pay</Text>
          <Text style={st.owedValue} testID="fees-owed">{naira(owed)}</Text>
          {/* The sum says it; only "all paid" gets words (UI text kept to labels). */}
          {owed ? null : <Text style={st.owedNote}>All paid</Text>}
        </View>
      ) : null}
      {[...byChild.entries()].map(([child, invoices]) => (
        <View key={child}>
          <SectionTitle title={child} />
          <Group>
            {invoices.map((i, n) => (
              <Row key={i.id} icon="doc" title={i.title} last={n === invoices.length - 1} testID={`invoice-${i.id}`}
                sub={`${i.number} · ${i.class}${i.due_on ? ` · due ${shortDate(i.due_on)}` : ""}`}
                onPress={() => router.push({ pathname: "/school/fees/[key]", params: { key: i.pay_key } })}
                right={
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Text style={st.amount}>{naira(i.status === "paid" ? i.total_kobo : i.balance_kobo)}</Text>
                    <Badge label={isOverdue(i, today()) ? "Overdue" : feeStatusLabel[i.status]} tone={isOverdue(i, today()) ? "danger" : feeStatusTone[i.status]} />
                  </View>
                } />
            ))}
          </Group>
        </View>
      ))}
    </Screen>
  );
}

const METHODS = ["bank_transfer", "pos", "cash", "other"] as const;

export function Invoice({ payKey }: { payKey: string }) {
  const colors = useColors();
  const st = useSt();
  const q = useQuery({ queryKey: ["school", "fees", "pay", payKey], queryFn: () => api.get("/api/v1/fees/pay/{key}", { params: { key: payKey } }) });
  const [sending, setSending] = useState(false);
  // The form opens where the button was, low on the page: it is scrolled
  // up into view as it appears, or the tap looked like it did nothing (on a
  // 667-point phone the whole form was below the screen's foot).
  const scroller = useRef<ScrollView>(null);
  // Once per opening: the form's own changes (a photo added) re-lay it out.
  const shown = useRef(false);
  const inv = q.data?.invoice;
  // Why a print was refused, in the API's own words, kept on the screen
  // until the next try: a limit ("wait a minute") is a sentence to read and
  // act on, which a toast shows for too short a time.
  const [printRefused, setPrintRefused] = useState("");
  const pdf = (path: string, name: string) => { setPrintRefused(""); return openPdf(path, name).catch((e) => setPrintRefused(errText(e))); };
  const open = inv && (inv.status === "unpaid" || inv.status === "part_paid");
  return (
    <Screen title={inv ? inv.number : "Invoice"} refreshing={q.isRefetching} onRefresh={() => q.refetch()} scrollRef={scroller}>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {inv && q.data ? (
        <>
          <Card style={{ marginHorizontal: gutter, gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={st.school}>{q.data.school}</Text>
              <Badge label={feeStatusLabel[inv.status]} tone={feeStatusTone[inv.status]} />
            </View>
            <Text style={st.invTitle}>{inv.title}</Text>
            <Text style={st.meta}>{`${inv.billed_name} · ${inv.class}${inv.term ? ` · ${inv.term}` : ""}`}</Text>
            {inv.due_on ? <Text style={[st.meta, isOverdue(inv, today()) && { color: colors.dangerFg, fontWeight: "700" }]}>{`Due ${shortDate(inv.due_on)}`}</Text> : null}
            <View style={st.lines}>
              {(inv.lines ?? []).map((l, i) => (
                <View key={i} style={st.lineRow}><Text style={st.lineLabel}>{l.label}</Text><Text style={st.lineAmt}>{naira(l.amount_kobo)}</Text></View>
              ))}
              <View style={[st.lineRow, st.sumTop]}><Text style={st.sumLabel}>Total</Text><Text style={st.sumAmt}>{naira(inv.total_kobo)}</Text></View>
              {inv.paid_kobo ? <View style={st.lineRow}><Text style={st.lineLabel}>Paid</Text><Text style={[st.lineAmt, { color: colors.ok }]}>{`− ${naira(inv.paid_kobo)}`}</Text></View> : null}
              <View style={st.lineRow}><Text style={st.sumLabel}>Balance</Text><Text style={st.sumAmt} testID="invoice-balance">{naira(inv.balance_kobo)}</Text></View>
            </View>
          </Card>
          {printRefused ? <Note tone="warn" text={printRefused} style={{ marginHorizontal: gutter, marginTop: 12 }} testID="print-refused" /> : null}
          {inv.status === "cancelled" ? <Note tone="warn" text={`Cancelled: ${inv.cancel_reason}`} style={{ marginHorizontal: gutter, marginTop: 12 }} /> : null}

          {open && inv.instructions ? (
            <>
              <SectionTitle title="How to pay" />
              <Card style={{ marginHorizontal: gutter, gap: 10 }}>
                <Text style={st.instr} selectable>{inv.instructions}</Text>
                {/* The account numbers and the reference, each copied with
                    a tap for the bank's app (the text stays selectable too). */}
                {accountNumbersIn(inv.instructions).map((n) => <CopyRow key={n} label="Account number" value={n} />)}
                <CopyRow label="Reference" value={inv.number} />
                <Text style={st.meta}>danitex takes no money: you pay the school directly, then send the proof below.</Text>
              </Card>
            </>
          ) : null}

          {open ? (sending
            ? <View onLayout={(e) => {
                if (shown.current) return;
                shown.current = true;
                scroller.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 8), animated: true });
              }}>
                <ProofForm payKey={payKey} balance={inv.balance_kobo} onDone={() => setSending(false)} />
              </View>
            : <Button kind="primary" icon="upload" label="Send proof of payment" onPress={() => { shown.current = false; setSending(true); }} style={{ marginHorizontal: gutter, marginTop: 16 }} testID="send-proof" />) : null}

          {(q.data.proofs ?? []).length ? (
            <>
              <SectionTitle title="Proofs you sent" />
              <Group>
                {(q.data.proofs ?? []).map((p, i, all) => (
                  <Row key={p.id} icon="doc" last={i === all.length - 1} title={`${naira(p.amount_kobo)} · ${methodLabel[p.method]}`}
                    sub={`Paid ${shortDate(p.paid_on)}${p.decline_reason ? ` · ${p.decline_reason}` : ""}`}
                    right={<Badge label={proofStatusLabel[p.status]} tone={p.status === "confirmed" ? "ok" : p.status === "declined" ? "danger" : "info"} />} />
                ))}
              </Group>
            </>
          ) : null}

          {(q.data.payments ?? []).length ? (
            <>
              <SectionTitle title="Payments and receipts" />
              <Group>
                {(q.data.payments ?? []).filter((p) => !p.reversed_at).map((p, i, all) => (
                  <Row key={p.id} icon="check" last={i === all.length - 1} title={`${naira(p.amount_kobo)} · ${methodLabel[p.method]}`}
                    sub={`${shortDate(p.paid_on)} · receipt ${p.receipt}`}
                    onPress={() => pdf(`/api/v1/fees/pay/${encodeURIComponent(payKey)}/receipts/${p.id}`, `Receipt ${p.receipt}.pdf`)} />
                ))}
              </Group>
            </>
          ) : null}
          <Button icon="download" label="The invoice (PDF)" onPress={() => pdf(`/api/v1/fees/pay/${encodeURIComponent(payKey)}/pdf`, `Invoice ${inv.number}.pdf`)}
            style={{ marginHorizontal: gutter, marginTop: 20 }} />
        </>
      ) : null}
    </Screen>
  );
}


/** Send proof of payment: how much, when, how, the bank's reference, and a
 * photo or PDF of the slip. The amount is checked against the balance
 * before sending (fees.ts proofProblem); the API checks again. */
/** A value to copy: what it is, the value, and Copy (the phone's clipboard). */
function CopyRow({ label, value }: { label: string; value: string }) {
  const st = useSt();
  const toast = useToast();
  const b = useBrand();
  return (
    <View style={st.copy}>
      <View style={{ flex: 1 }}>
        <Text style={st.copyLabel}>{label}</Text>
        <Text style={st.copyValue} selectable>{value}</Text>
      </View>
      <Button small icon="copy" label="Copy" accessibilityLabel={`Copy the ${label.toLowerCase()}`}
        onPress={() => Clipboard.setStringAsync(value).then(() => toast(`${label} copied`), () => toast("Could not copy", { error: true }))}
        style={{ borderColor: b.line }} testID={`copy-${label === "Reference" ? "reference" : value}`} />
    </View>
  );
}

function ProofForm({ payKey, balance, onDone }: { payKey: string; balance: number; onDone: () => void }) {
  const colors = useColors();
  const st = useSt();
  const b = useBrand();
  const toast = useToast();
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const [method, setMethod] = useState<(typeof METHODS)[number]>("bank_transfer");
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<Picked | null>(null);
  const kobo = koboFrom(amount);
  const problem = amount ? proofProblem(kobo, balance) : null;

  const choose = async (way: PickWay) => {
    try {
      const f = await pickFile(way, "proof");
      if (f) setFile(f);
    } catch (e) {
      toast((e as Error).message, { error: true });
    }
  };

  const send = useMutation({
    mutationFn: async () => api.upload("/api/v1/fees/pay/{key}/proofs", await fileForm(file!), {
      params: { key: payKey },
      // The details go in the query and the file in the body, as the API takes them.
      query: { amount_kobo: kobo!, paid_on: paidOn, method, reference: reference.trim() || undefined },
    }),
    onSuccess: () => { toast("Sent. The school will confirm it."); qc.invalidateQueries({ queryKey: ["school", "fees"] }); onDone(); },
    // A refusal stays in the form, in the API's words (send.error below):
    // "ten proofs are waiting" (409) says what to do next, and the file
    // and the amount are still there to send again.
  });

  return (
    <Card style={{ marginHorizontal: gutter, marginTop: 16, gap: 10 }}>
      <Text style={st.formTitle}>Send proof of payment</Text>
      <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={`Amount paid, up to ${naira(balance)}`} placeholderTextColor={colors.subtle}
        style={[st.input, !!problem && { borderColor: colors.danger }]} accessibilityLabel="Amount paid in naira" testID="proof-amount" />
      {problem ? <Text style={st.err}>{problem}</Text> : null}
      <DatePicker label="Paid on" value={paidOn} onChange={setPaidOn} max={today()} testID="proof-paid-on" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {METHODS.map((m) => <Chip key={m} label={methodLabel[m]} on={m === method} onPress={() => setMethod(m)} />)}
      </View>
      <TextInput value={reference} onChangeText={setReference} placeholder="Bank reference (optional)" placeholderTextColor={colors.subtle} style={st.input} accessibilityLabel="Reference" />
      {file ? (
        <View style={st.file}>
          <Icon name="doc" size={20} color={b.primary} />
          <Text style={{ flex: 1, color: colors.text }} numberOfLines={1}>{file.name}</Text>
          <Pressable onPress={() => setFile(null)} accessibilityRole="button" accessibilityLabel="Remove the file" hitSlop={8}><Icon name="x" size={18} /></Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {Platform.OS !== "web" ? <Button small icon="camera" label="Photo" onPress={() => choose("camera")} style={{ flex: 1 }} /> : null}
          <Button small icon="upload" label="Gallery" onPress={() => choose("library")} style={{ flex: 1 }} />
          <Button small icon="doc" label="PDF" onPress={() => choose("pdf")} style={{ flex: 1 }} />
        </View>
      )}
      {send.error ? <Note tone="warn" text={errText(send.error)} testID="proof-refused" /> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label="Cancel" onPress={onDone} style={{ flex: 1 }} />
        <Button kind="primary" label="Send" icon="send" busy={send.isPending} disabled={!file || !kobo || !!problem || !paidOn}
          onPress={() => send.mutate()} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

export type { PayerView };

const useSt = makeStyles((colors) => ({
  copy: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, backgroundColor: colors.well },
  copyLabel: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase" },
  copyValue: { color: colors.text, fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"], letterSpacing: 0.5 },
  owed: { marginHorizontal: gutter, borderRadius: 18, padding: 18, marginTop: 4 },
  // The owed panel is the school's deep colour, dark in both schemes
  // (brandFrom), so its words stay white in both.
  owedLabel: { color: "rgba(255,255,255,0.8)", fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  owedValue: { color: "#fff", fontSize: 34, fontWeight: "800", letterSpacing: -0.6, marginTop: 2 },
  owedNote: { color: "rgba(255,255,255,0.85)", fontSize: 14, marginTop: 4, lineHeight: 19 },
  amount: { color: colors.text, fontSize: 15.5, fontWeight: "800", fontVariant: ["tabular-nums"] },
  school: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  invTitle: { color: colors.text, fontSize: 19, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 13.5 },
  lines: { marginTop: 10, gap: 6 },
  lineRow: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  lineLabel: { color: colors.text, fontSize: 15, flex: 1 },
  lineAmt: { color: colors.text, fontSize: 15, fontVariant: ["tabular-nums"] },
  sumTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 8, marginTop: 2 },
  sumLabel: { color: colors.text, fontSize: 15.5, fontWeight: "800" },
  sumAmt: { color: colors.text, fontSize: 16, fontWeight: "800", fontVariant: ["tabular-nums"] },
  instr: { color: colors.text, fontSize: 15, lineHeight: 21 },
  formTitle: { color: colors.text, fontSize: 17, fontWeight: "800" },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 12, height: 48, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  err: { color: colors.dangerFg, fontSize: 13.5, marginTop: -4 },
  file: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, backgroundColor: colors.well },
}));
