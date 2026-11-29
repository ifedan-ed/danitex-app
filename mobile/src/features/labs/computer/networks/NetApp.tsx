// The networks lab's desk on a phone (web/src/complabs/networks/NetApp.tsx):
// the tray, the desk, and what can be done with what is chosen, on the
// website's network (net.ts). This file only turns touches into net.ts's
// calls and draws the result.
//
// A finger does what the mouse does on the website: a press that moves is
// a drag (a device from the tray onto the desk, a device across it, or,
// with a cable chosen, from one device to another); a press that does not
// is a tap. Every drag has taps that do the same (tap a tray device and
// then the desk, or the tray device again for the first free spot; with a
// cable chosen, tap one device and then the other), so no one needs one.
//
// The touches are the plain responder props, as the photosynthesis kit's
// slider (no PanResponder, whose handlers outlive the props they were made
// with). The drawing takes no touches itself (pointerEvents none), so the
// desk's own view is the one touched and locationX is in its frame; a
// drag then follows the finger's travel in page coordinates.
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button, Chip, Segmented, tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { useLabText } from "../LabFrame";
import { svgFont, useCl } from "../palette";
import { DeviceArt, useNet, type NetColours } from "./DeviceArt";
import {
  H, W, addDevice, cutLink, describeShape, deviceOf, fitTerminator, freePorts, freeSpot, hosts, join, kinds, linkName, linkOf, media, moveDevice, portName, power,
  removeDevice, removeLink, renewLink, sendPacket, shapes, takeOffTerminator, trayOrder,
  type Device, type DeviceKind, type Link, type Medium, type Net, type Port, type Trip,
} from "./net";

const SLOP = 8;
const HOP_MS = 420;
const mediumOrder: readonly Medium[] = ["utp", "coax", "fibre", "wifi"];
type LinkLook = { stroke: string; strokeWidth: number; strokeDasharray?: string };
// Each cable's look, from the scheme's network colours.
const linkStyleOf = (nc: NetColours): Record<Medium, LinkLook> => ({
  utp: { stroke: nc.utp, strokeWidth: 3.5 }, coax: { stroke: nc.coax, strokeWidth: 5.5 }, fibre: { stroke: nc.fibre, strokeWidth: 3.5 }, wifi: { stroke: nc.wifi, strokeWidth: 2.5, strokeDasharray: "3 7" },
});

type Hit = { type: "device" | "link"; id: string } | { type: "floor" };
type Press = { hit: Hit; x: number; y: number; px: number; py: number; moved: boolean; cable: boolean };

// What is under a point of the desk: a device (its box, front first), a
// cable (within a finger's width of its line), or the desk itself.
function hitAt(net: Net, x: number, y: number, except?: string): Hit {
  for (let i = net.devices.length - 1; i >= 0; i--) {
    const d = net.devices[i] as Device;
    if (d.id !== except && Math.abs(x - d.x) <= 34 && y - d.y >= -30 && y - d.y <= 48) return { type: "device", id: d.id };
  }
  if (except) return { type: "floor" };
  for (const l of net.links) {
    const a = deviceOf(net, l.a) as Device;
    const b = deviceOf(net, l.b) as Device;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const f = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(a.x + f * dx - x, a.y + f * dy - y) <= 14) return { type: "link", id: l.id };
  }
  return { type: "floor" };
}

function socketsOf(net: Net, d: Device): string[] {
  return (Object.keys(kinds[d.kind].ports) as Port[]).map((p) => {
    const n = kinds[d.kind].ports[p] ?? 0;
    return `${p === "bnc" ? "BNC T-connector sides" : p === "wifi" ? "Wi-Fi places" : `${portName[p]}s`}: ${freePorts(net, d, p)} of ${n} free`;
  });
}

function TrayIcon({ kind }: { kind: DeviceKind }) {
  return <Svg width={34} height={26} viewBox="-30 -25 60 46" accessible={false}><DeviceArt kind={kind} /></Svg>;
}

export function NetApp({ net, onChange, locked, exam, lesson }: { net: Net; onChange: (n: Net) => void; locked?: boolean; exam?: boolean; lesson?: readonly string[] }) {
  const [width, setWidth] = useState(340);
  const scale = width / W;
  const [said, setSaid] = useState<{ text: string; tone?: "danger" | "success" }>({ text: "" });
  const [cable, setCable] = useState<Medium | null>(null);
  const [arming, setArming] = useState<DeviceKind | null>(null);
  const [chosen, setChosen] = useState<Exclude<Hit, { type: "floor" }> | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ id: string; x: number; y: number } | null>(null);
  const [rubber, setRubber] = useState<{ from: string; x: number; y: number } | null>(null);
  const [ghost, setGhost] = useState<{ kind: DeviceKind; x: number; y: number } | null>(null);
  const [trip, setTrip] = useState<{ trip: Trip; t: number } | null>(null);
  const [sendFrom, setSendFrom] = useState("");
  const [sendTo, setSendTo] = useState("");
  const [joinBy, setJoinBy] = useState<Medium>("utp");
  const press = useRef<Press | null>(null);
  const trayPress = useRef<{ kind: DeviceKind; px: number; py: number; moved: boolean } | null>(null);
  const root = useRef<View>(null);
  const deskView = useRef<View>(null);
  const origins = useRef<{ root?: { x: number; y: number }; desk?: { x: number; y: number; w: number; h: number } }>({});
  const ends = hosts(net);
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const cl = useCl();
  const nc = useNet();
  const linkStyle = useMemo(() => linkStyleOf(nc), [nc]);
  // The desk's ground is the network drawing's own colour, not the app's.
  const deskGround = useMemo(() => ({ backgroundColor: nc.desk }), [nc]);

  const say = (text: string, tone?: "danger" | "success") => setSaid({ text, tone });
  const act = (next: Net | string, says = "") => {
    if (locked) return false;
    if (typeof next === "string") { say(next, "danger"); return false; }
    onChange(next);
    setTrip(null);
    say(says);
    return true;
  };

  useEffect(() => {
    if (!trip || trip.t >= trip.trip.path.length - 1) return;
    let start: number | undefined;
    let frame = requestAnimationFrame(function step(now) {
      start ??= now - trip.t * HOP_MS;
      const tt = Math.min(trip.trip.path.length - 1, (now - start) / HOP_MS);
      setTrip((x) => (x && x.trip === trip.trip ? { ...x, t: tt } : x));
      if (tt < trip.trip.path.length - 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // Only a new journey starts the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.trip]);

  const place = (kind: DeviceKind, at: { x: number; y: number }) => {
    const next = addDevice(net, kind, at.x, at.y);
    setArming(null);
    if (act(next) && typeof next !== "string") {
      const d = next.devices[next.devices.length - 1] as Device;
      setChosen({ type: "device", id: d.id });
      say(`${d.name} is on the desk.`);
    }
  };
  const joinWith = (a: string, b: string, medium: Medium) => {
    setFrom(null);
    act(join(net, a, b, medium), `${deviceOf(net, a)?.name} and ${deviceOf(net, b)?.name} joined by ${media[medium].name}.`);
  };
  const tapHit = (hit: Hit, at: { x: number; y: number }) => {
    if (hit.type === "floor") {
      if (arming) { place(arming, at); return; }
      setChosen(null);
      setFrom(null);
      return;
    }
    if (hit.type === "link") { setChosen(chosen?.id === hit.id ? null : hit); say(""); return; }
    const d = deviceOf(net, hit.id) as Device;
    if (cable) {
      if (from === null) { setFrom(d.id); say(`${d.name}: now tap the device to join it to.`); return; }
      if (from === d.id) { setFrom(null); say(""); return; }
      joinWith(from, d.id, cable);
      return;
    }
    setChosen(chosen?.id === d.id ? null : hit);
    say("");
  };

  // ---- The desk ---------------------------------------------------------------
  const deskTouch = {
    onStartShouldSetResponder: () => !locked,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const { locationX, locationY, pageX, pageY } = e.nativeEvent;
      const x = locationX / scale;
      const y = locationY / scale;
      press.current = { hit: hitAt(net, x, y), x, y, px: pageX, py: pageY, moved: false, cable: cable !== null };
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const p = press.current;
      if (!p || p.hit.type !== "device") return;
      const dx = e.nativeEvent.pageX - p.px;
      const dy = e.nativeEvent.pageY - p.py;
      if (!p.moved && Math.hypot(dx, dy) < SLOP) return;
      p.moved = true;
      const at = { x: p.x + dx / scale, y: p.y + dy / scale };
      if (p.cable) setRubber({ from: p.hit.id, ...at });
      else setMoving({ id: p.hit.id, ...at });
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      const p = press.current;
      press.current = null;
      setMoving(null);
      setRubber(null);
      if (!p || locked) return;
      const at = { x: p.x + (e.nativeEvent.pageX - p.px) / scale, y: p.y + (e.nativeEvent.pageY - p.py) / scale };
      if (!p.moved) { tapHit(p.hit, { x: p.x, y: p.y }); return; }
      if (p.hit.type !== "device") return;
      if (p.cable && cable) {
        const under = hitAt(net, at.x, at.y, p.hit.id);
        if (under.type === "device") joinWith(p.hit.id, under.id, cable);
        else say("Let go over another device to join them.");
        return;
      }
      onChange(moveDevice(net, p.hit.id, at.x, at.y));
    },
    onResponderTerminate: () => { press.current = null; setMoving(null); setRubber(null); },
  };

  // ---- The tray -----------------------------------------------------------------
  const trayTap = (kind: DeviceKind) => {
    if (locked) return;
    tap();
    if (arming === kind) { place(kind, freeSpot(net)); return; }
    setArming(kind);
    setCable(null);
    setFrom(null);
    say(`Tap the desk where the ${kinds[kind].name.toLowerCase()} goes, or tap ${kinds[kind].name} again.`);
  };
  const trayTouch = (kind: DeviceKind) => ({
    onStartShouldSetResponder: () => !locked,
    onResponderTerminationRequest: () => !trayPress.current?.moved,
    onResponderGrant: (e: GestureResponderEvent) => {
      trayPress.current = { kind, px: e.nativeEvent.pageX, py: e.nativeEvent.pageY, moved: false };
      // Where the desk and this screen are, for the drop and the dragged picture.
      root.current?.measure?.((_x, _y, _w, _h, px, py) => { origins.current.root = { x: px, y: py }; });
      deskView.current?.measure?.((_x, _y, w, h, px, py) => { origins.current.desk = { x: px, y: py, w, h }; });
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const p = trayPress.current;
      if (!p) return;
      const { pageX, pageY } = e.nativeEvent;
      if (!p.moved && Math.hypot(pageX - p.px, pageY - p.py) < SLOP) return;
      p.moved = true;
      const r = origins.current.root;
      if (r) setGhost({ kind, x: pageX - r.x, y: pageY - r.y });
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      const p = trayPress.current;
      trayPress.current = null;
      setGhost(null);
      if (!p) return;
      if (!p.moved) { trayTap(kind); return; }
      const d = origins.current.desk;
      const { pageX, pageY } = e.nativeEvent;
      if (d && pageX >= d.x && pageX <= d.x + d.w && pageY >= d.y && pageY <= d.y + d.h) place(kind, { x: (pageX - d.x) / scale, y: (pageY - d.y) / scale });
      else say(`Let go over the desk to put the ${kinds[kind].name.toLowerCase()} there.`);
    },
    onResponderTerminate: () => { trayPress.current = null; setGhost(null); },
  });

  const chooseCable = (m: Medium) => {
    const off = cable === m;
    setCable(off ? null : m);
    setArming(null);
    setFrom(null);
    if (!off) setJoinBy(m);
    say(off ? "" : `${media[m].short}: drag from one device to another, or tap one and then the other.`);
  };

  const sendNow = () => {
    if (locked || !deviceOf(net, sendFrom) || !deviceOf(net, sendTo) || sendFrom === sendTo) return;
    const { net: next, trip: tr } = sendPacket(net, sendFrom, sendTo);
    onChange(next);
    say(tr.says, tr.reached ? "success" : "danger");
    setTrip({ trip: tr, t: 0 });
  };

  const at = (id: string) => {
    const d = deviceOf(net, id) as Device;
    return moving?.id === id ? { x: moving.x, y: moving.y } : { x: d.x, y: d.y };
  };
  const chosenDevice = chosen?.type === "device" ? deviceOf(net, chosen.id) : undefined;
  const chosenLink = chosen?.type === "link" ? linkOf(net, chosen.id) : undefined;
  const shown = useMemo(() => (exam ? [] : shapes(net).map((s) => describeShape(net, s))), [net, exam]);

  const packetAt = (() => {
    if (!trip) return null;
    const { path } = trip.trip;
    const i = Math.min(Math.floor(trip.t), path.length - 1);
    const f = trip.t - i;
    const a = at(path[i] as string);
    const b = at((path[i + 1] ?? path[i]) as string);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, done: trip.t >= path.length - 1 };
  })();
  const copies = !trip ? [] : trip.trip.floods.map((lid) => {
    const l = linkOf(net, lid) as Link;
    const ia = trip.trip.path.indexOf(l.a);
    const ib = trip.trip.path.indexOf(l.b);
    const [p, q, k] = ia >= ib ? [l.a, l.b, Math.max(ia, 0)] : [l.b, l.a, ib];
    const f = Math.max(0, Math.min(1, trip.t - k));
    const a = at(p);
    const b = at(q);
    return { id: lid, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, shown: trip.t >= k };
  });
  const stopMark = (() => {
    if (!trip || trip.trip.reached || !packetAt?.done || !trip.trip.stop) return null;
    const s = trip.trip.stop;
    if (s.link) { const l = linkOf(net, s.link); if (l) { const a = at(l.a); const b = at(l.b); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; } }
    return at(s.device ?? s.at);
  })();
  const onPath = new Set(trip && packetAt?.done ? trip.trip.links : []);

  return (
    <View ref={root} style={{ gap: 10 }} collapsable={false}>
      {lesson && lesson.length > 0 ? <View style={st.lesson}>{lesson.map((p) => <Text key={p} style={t.body}>{p}</Text>)}</View> : null}
      <View style={st.row} accessibilityLabel="Cables">
        {mediumOrder.map((m) => <Chip key={m} label={media[m].short} on={cable === m} onPress={() => chooseCable(m)} testID={`cable-${m}`} />)}
      </View>
      <View style={st.tray} accessibilityLabel="Devices">
        {trayOrder.map((k) => (
          <View key={k} {...trayTouch(k)} style={[st.trayItem, arming === k && st.trayOn]} accessible accessibilityRole="button" accessibilityLabel={kinds[k].name}
            accessibilityState={{ selected: arming === k }} onAccessibilityTap={() => trayTap(k)} testID={`tray-${k}`}>
            <TrayIcon kind={k} />
            <Text style={st.trayText} numberOfLines={1}>{kinds[k].name}</Text>
          </View>
        ))}
      </View>
      <View ref={deskView} collapsable={false} {...deskTouch} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[st.desk, deskGround, { height: (width * H) / W }]}
        accessibilityLabel={`The desk: ${net.devices.map((d) => d.name).join(", ") || "empty"}`} testID="net-desk">
        <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} pointerEvents="none">
          {net.areas?.map((r) => (
            <G key={r.label}>
              <Rect x={r.x} y={r.y} width={r.w} height={r.h} rx={14} fill={nc.grid} stroke={cl.borderStrong} strokeWidth={1.5} strokeDasharray="6 5" />
              <SvgText x={r.x + 14} y={r.y + 28} fontSize={20} fontWeight="600" fill={cl.muted} fontFamily={svgFont}>{r.label}</SvgText>
            </G>
          ))}
          {net.apart && net.areas && net.areas.length === 2 ? (
            <G>
              <Path d={`M${(net.areas[0]?.x ?? 0) + (net.areas[0]?.w ?? 0) - 40} ${H - 22} H${(net.areas[1]?.x ?? 0) + 40}`} stroke={cl.subtle} strokeWidth={1.5} />
              <SvgText x={W / 2} y={H - 30} fontSize={20} fontWeight="700" fill={cl.muted} textAnchor="middle" fontFamily={svgFont}>{`${net.apart} m`}</SvgText>
            </G>
          ) : null}
          {net.links.map((l) => {
            const a = at(l.a);
            const b = at(l.b);
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const halo = chosenLink?.id === l.id ? cl.primary : onPath.has(l.id) ? (trip?.trip.reached ? cl.ok : cl.danger) : null;
            return (
              <G key={l.id}>
                {halo ? <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={halo} strokeOpacity={0.25} strokeWidth={20} strokeLinecap="round" /> : null}
                {l.cut ? (
                  <>
                    <Line x1={a.x} y1={a.y} x2={mx - (b.x - a.x) * 0.06} y2={my - (b.y - a.y) * 0.06} {...linkStyle[l.medium]} strokeLinecap="round" />
                    <Line x1={mx + (b.x - a.x) * 0.06} y1={my + (b.y - a.y) * 0.06} x2={b.x} y2={b.y} {...linkStyle[l.medium]} strokeLinecap="round" />
                    <Path d={`M${mx - 7} ${my - 7} l14 14 M${mx + 7} ${my - 7} l-14 14`} stroke={cl.danger} strokeWidth={4} strokeLinecap="round" />
                  </>
                ) : <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...linkStyle[l.medium]} strokeLinecap="round" />}
              </G>
            );
          })}
          {rubber ? <Line x1={at(rubber.from).x} y1={at(rubber.from).y} x2={rubber.x} y2={rubber.y} {...linkStyle[cable ?? "utp"]} strokeDasharray="8 6" strokeOpacity={0.7} /> : null}
          {net.devices.map((d) => {
            const p = at(d.id);
            const on = chosenDevice?.id === d.id || from === d.id;
            return (
              <G key={d.id} transform={`translate(${p.x} ${p.y})`}>
                {on ? <Rect x={-48} y={-30} width={96} height={78} rx={10} fill={cl.primary} fillOpacity={0.12} stroke={cl.primary} strokeWidth={2.5} strokeDasharray={from === d.id ? "6 4" : undefined} /> : null}
                <G opacity={d.off ? 0.35 : 1}><DeviceArt kind={d.kind} /></G>
                {d.terminator ? <G><Path d="M-30 16 h-8" stroke={nc.coax} strokeWidth={3} /><Rect x={-46} y={11} width={9} height={10} rx={2} fill={nc.coax} /></G> : null}
                {d.off ? <SvgText y={-26} fontSize={15} fontWeight="700" fill={colors.dangerFg} textAnchor="middle" fontFamily={svgFont}>OFF</SvgText> : null}
                <SvgText y={38} fontSize={18} fontWeight="600" fill={cl.text} textAnchor="middle" fontFamily={svgFont}>{d.name}</SvgText>
              </G>
            );
          })}
          {copies.map((c) => (c.shown ? <Circle key={c.id} cx={c.x} cy={c.y} r={5} fill={cl.subtle} opacity={0.7} /> : null))}
          {packetAt && !(trip?.trip.reached === false && packetAt.done) ? <Circle cx={packetAt.x} cy={packetAt.y} r={8} fill={cl.primary} stroke={cl.surface} strokeWidth={2.5} /> : null}
          {stopMark ? <Path d={`M${stopMark.x - 10} ${stopMark.y - 10} l20 20 M${stopMark.x + 10} ${stopMark.y - 10} l-20 20`} stroke={cl.danger} strokeWidth={5} strokeLinecap="round" /> : null}
        </Svg>
      </View>
      <Text style={[t.body, said.tone === "danger" && { color: colors.dangerFg, fontWeight: "600" }, said.tone === "success" && { color: colors.okFg }]} accessibilityLiveRegion="polite" testID="net-said">{said.text}</Text>

      {chosenDevice ? (
        <View style={st.panel} accessibilityLabel={chosenDevice.name}>
          <Text style={st.h}>{chosenDevice.name}</Text>
          <Text style={t.muted}>{kinds[chosenDevice.kind].what}</Text>
          {socketsOf(net, chosenDevice).map((s) => <Text key={s} style={st.small}>{`• ${s}`}</Text>)}
          <Text style={t.micro}>Join to</Text>
          <Segmented value={joinBy} options={mediumOrder.map((m): [Medium, string] => [m, m === "fibre" ? "Fibre" : media[m].short])} onChange={setJoinBy} />
          <View style={st.row}>
            {net.devices.filter((d) => d.id !== chosenDevice.id).map((d) => <Chip key={d.id} label={d.name} onPress={() => joinWith(chosenDevice.id, d.id, joinBy)} testID={`join-${d.name}`} />)}
          </View>
          <View style={t.actions}>
            <Button small icon="zap" label={chosenDevice.off ? "Switch on" : "Switch off"} onPress={() => act(power(net, chosenDevice.id), `${chosenDevice.name} switched ${chosenDevice.off ? "on" : "off"}.`)} testID="dev-power" />
            {kinds[chosenDevice.kind].ports.bnc ? (chosenDevice.terminator
              ? <Button small label="Take off the terminator" onPress={() => act(takeOffTerminator(net, chosenDevice.id), "Terminator taken off.")} testID="dev-term" />
              : <Button small label="Fit a terminator" onPress={() => act(fitTerminator(net, chosenDevice.id), `Terminator fitted on ${chosenDevice.name}.`)} testID="dev-term" />) : null}
            <Button small icon="trash" label="Remove" onPress={() => { if (act(removeDevice(net, chosenDevice.id), `${chosenDevice.name} removed.`)) setChosen(null); }} testID="dev-remove" />
          </View>
        </View>
      ) : null}
      {chosenLink ? (
        <View style={st.panel} accessibilityLabel="The link chosen">
          <Text style={st.h}>{`${linkName(net, chosenLink)}${chosenLink.cut ? ": cut" : ""}`}</Text>
          <Text style={t.muted}>{media[chosenLink.medium].what}</Text>
          {chosenLink.medium !== "wifi" ? <Text style={st.small}>{`${portName[chosenLink.port]} at each end.`}</Text> : null}
          <View style={t.actions}>
            {chosenLink.medium !== "wifi" && !chosenLink.cut ? <Button small label="Cut the cable" onPress={() => act(cutLink(net, chosenLink.id), "Cable cut.")} testID="link-cut" /> : null}
            {chosenLink.medium !== "wifi" ? <Button small icon="reset" label="Replace the cable" onPress={() => act(renewLink(net, chosenLink.id), "A new cable is in.")} testID="link-renew" /> : null}
            <Button small icon="trash" label={chosenLink.medium === "wifi" ? "Disconnect" : "Remove the cable"} onPress={() => { if (act(removeLink(net, chosenLink.id), chosenLink.medium === "wifi" ? "Wi-Fi disconnected." : "Cable removed.")) setChosen(null); }} testID="link-remove" />
          </View>
        </View>
      ) : null}

      <View style={st.panel} accessibilityLabel="Send a packet">
        <Text style={t.micro}>Send a packet</Text>
        <Text style={st.small}>From</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          {ends.map((d) => <Chip key={d.id} label={d.name} on={sendFrom === d.id} onPress={() => setSendFrom(d.id)} testID={`from-${d.name}`} />)}
        </ScrollView>
        <Text style={st.small}>To</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          {ends.map((d) => <Chip key={d.id} label={d.name} on={sendTo === d.id} onPress={() => setSendTo(d.id)} testID={`to-${d.name}`} />)}
        </ScrollView>
        <Button kind="primary" icon="send" label="Send" disabled={locked || !deviceOf(net, sendFrom) || !deviceOf(net, sendTo) || sendFrom === sendTo} onPress={sendNow} testID="net-send" />
      </View>
      {shown.length > 0 ? (
        <View style={{ gap: 2 }} accessibilityLabel="Topology" testID="net-shape">
          <Text style={t.micro}>Topology</Text>
          {shown.map((s, i) => <Text key={i} style={t.body}>{s}</Text>)}
        </View>
      ) : null}
      {ghost ? (
        <View pointerEvents="none" style={[st.ghost, { left: ghost.x - 28, top: ghost.y - 22 }]}>
          <Svg width={56} height={44} viewBox="-30 -25 60 46"><DeviceArt kind={ghost.kind} /></Svg>
        </View>
      ) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  lesson: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.infoBg, borderWidth: 1, borderColor: colors.infoBd },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chips: { gap: 6, paddingRight: 8 },
  tray: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  trayItem: { width: "23.5%", minHeight: 58, alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  trayOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  trayText: { color: colors.text, fontSize: 11.5, fontWeight: "600" },
  desk: { borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, overflow: "hidden" },
  panel: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  h: { color: colors.text, fontSize: 16, fontWeight: "800" },
  small: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  ghost: { position: "absolute", opacity: 0.85 },
}));
