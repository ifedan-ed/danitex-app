// The computer under attack, on a phone (web/src/complabs/safety/Computer.tsx):
// the antivirus first, since it is what the learner works, then the files
// of the place chosen, the drives, and a line saying what the last action
// did. A threat is invisible in the file list, as on a real computer; only
// a scan names it.
import { useState } from "react";
import { Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Badge, Button, Chip } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { useLabText } from "../LabFrame";
import {
  act, active, backup, dateSaid, fileOf, LATEST_DEFS, lastScan, malwareOf, open, pay, placeLabel, plug, restore, scan, update,
  type Pc, type Place,
} from "./malware";

const places: readonly Place[] = ["docs", "downloads", "programs", "system", "flash", "backup"];

export function Computer({ pc, onChange, locked }: { pc: Pc; onChange: (next: Pc) => void; locked: boolean }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [place, setPlace] = useState<Place>(pc.flash ? "flash" : "docs");
  const go = (next: Pc) => { if (!locked) onChange(next); };
  const reachable = (p: Place) => (p === "flash" ? pc.flash : p === "backup" ? pc.backupDisk : true);
  const shown = reachable(place) ? pc.files.filter((f) => f.place === place && f.state === "ok") : [];
  const s = lastScan(pc);
  const ransom = pc.struck && pc.files.some((f) => active(f) && malwareOf(f.malware!).kind === "ransomware");
  const threats = s ? s.found.filter((x) => { const f = fileOf(pc, x.file); return f && active(f); }) : [];
  return (
    <View style={st.win} testID="computer">
      {ransom ? (
        <View style={st.ransom} accessibilityRole="alert" testID="ransom">
          <Text style={st.ransomText}>YOUR FILES ARE ENCRYPTED. Pay ₦250,000 within 48 hours to get the key.</Text>
          <Button small label="Pay the ransom" disabled={locked} onPress={() => go(pay(pc))} testID="pay" />
        </View>
      ) : null}
      <View style={st.pane}>
        <View style={st.head}>
          <Text style={t.micro}>Antivirus</Text>
          {pc.defs !== LATEST_DEFS ? <Badge tone="danger" label="Out of date" /> : <Badge tone="ok" label="Up to date" />}
        </View>
        <Text style={t.body}>{`Definitions: ${dateSaid(pc.defs)}`}</Text>
        <View style={t.actions}>
          <Button small label="Update definitions" disabled={locked} onPress={() => go(update(pc))} testID="av-update" />
          <Button small kind="primary" label="Scan the computer" disabled={locked} onPress={() => go(scan(pc, "computer"))} testID="av-scan-computer" />
          <Button small kind="primary" label="Scan the flash drive" disabled={locked} onPress={() => go(scan(pc, "flash"))} testID="av-scan-flash" />
        </View>
        {s ? (
          <View style={st.report} testID="scan-result">
            <Text style={t.body}>{`${s.target === "flash" ? "Flash drive" : "Computer"}: ${s.scanned} files scanned with definitions of ${dateSaid(s.defs)}${s.defs !== LATEST_DEFS ? " (out of date)" : ""}.`}</Text>
            <Text style={[t.body, { fontWeight: "700" }]}>{`${s.found.length ? `${s.found.length} threat${s.found.length === 1 ? "" : "s"} found` : "No threats found"}${s.found.length > threats.length ? `; ${s.found.length - threats.length} dealt with` : ""}.`}</Text>
            {threats.map((x) => {
              const f = fileOf(pc, x.file)!;
              return (
                <View key={x.file} style={st.threat} testID={`threat-${f.name}`}>
                  <Text style={st.threatName}>{malwareOf(x.malware).name}</Text>
                  <Text style={t.body}>{`${f.name} in ${placeLabel[f.place]}`}</Text>
                  <View style={t.actions}>
                    <Button small label="Clean" disabled={locked} onPress={() => go(act(pc, x.file, "clean"))} testID={`clean-${f.name}`} />
                    <Button small label="Quarantine" disabled={locked} onPress={() => go(act(pc, x.file, "quarantine"))} testID={`quarantine-${f.name}`} />
                    <Button small kind="danger" label="Delete" disabled={locked} onPress={() => go(act(pc, x.file, "delete"))} testID={`delete-${f.name}`} />
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
        {pc.scans.length > 1 ? pc.scans.slice(0, -1).map((x, i) => (
          <Text key={i} style={t.muted}>{`Earlier: ${x.target === "flash" ? "flash drive" : "computer"}, definitions of ${dateSaid(x.defs)}: ${x.found.length} found`}</Text>
        )) : null}
      </View>
      <View style={[st.pane, st.line]}>
        <Text style={t.micro}>Files</Text>
        <View style={st.chips}>{places.map((p) => <Chip key={p} label={placeLabel[p]} on={p === place} onPress={() => setPlace(p)} testID={`place-${p}`} />)}</View>
        {!reachable(place) ? <Text style={t.muted}>Not plugged in.</Text> : shown.length === 0 ? <Text style={t.muted}>Empty.</Text> : shown.map((f) => (
          <View key={f.id} style={st.file}>
            <Icon name={f.encrypted ? "lock" : f.name.endsWith(".exe") ? "play" : "doc"} size={18} color={f.encrypted ? colors.danger : colors.muted} />
            <Text style={[t.body, { flex: 1 }, f.encrypted && { color: colors.dangerFg }]}>{`${f.name}${f.encrypted ? " (locked)" : ""}`}</Text>
            <Button small label="Open" disabled={locked} onPress={() => go(open(pc, f.id))} testID={`open-${f.name}`} />
          </View>
        ))}
        <Text style={t.micro}>Drives</Text>
        <View style={t.actions}>
          <Button small label={pc.flash ? "Unplug the flash drive" : "Plug in the flash drive"} disabled={locked} onPress={() => { go(plug(pc, "flash", !pc.flash)); if (!pc.flash) setPlace("flash"); }} testID="flash" />
          <Button small label={pc.backupDisk ? "Unplug the backup disk" : "Plug in the backup disk"} disabled={locked} onPress={() => go(plug(pc, "backup", !pc.backupDisk))} testID="backup-disk" />
          <Button small label="Back up documents" disabled={locked} onPress={() => go(backup(pc))} testID="backup" />
          <Button small label="Restore documents" disabled={locked} onPress={() => go(restore(pc))} testID="restore" />
        </View>
      </View>
      <Text style={st.said} testID="pc-said">{pc.said}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  win: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, overflow: "hidden", backgroundColor: colors.card },
  // The ransom note is the malware's own screen: dark red with white
  // letters in either scheme.
  ransom: { backgroundColor: "#7f1d1d", padding: 12, gap: 8 },
  ransomText: { color: "#fff", fontFamily: "monospace", fontSize: 14, lineHeight: 20 },
  pane: { padding: 12, gap: 10 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  report: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10, gap: 8, backgroundColor: colors.well },
  threat: { gap: 6, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.dangerBd, backgroundColor: colors.card },
  threatName: { fontFamily: "monospace", fontSize: 13.5, color: colors.dangerFg },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  file: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  said: { padding: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.well, color: colors.text, fontSize: 15, lineHeight: 21, minHeight: 46 },
}));
