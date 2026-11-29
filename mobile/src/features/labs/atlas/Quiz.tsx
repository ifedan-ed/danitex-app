// The label quiz (web/src/atlas/AtlasSystemPage.tsx Quiz): given a name,
// tap the part. Every part once in a shuffled order, the ones missed gone
// over again; the result is kept with the learner's progress
// (POST /atlas/quiz-attempts, mode "tap"). The question sits above the
// drawing so the name and the spots are on the screen together.
//
// Only the tap quiz is here. The website's other mode, dragging each name
// to its place, needs names and spots both on the screen at a size a finger
// can carry, which a phone-wide drawing of up to seventeen parts does not
// have room for; tapping asks the same knowledge.
import { useMemo, useState } from "react";
import { Platform, Text, View } from "react-native";
import Svg, { Circle, Text as SvgText } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { Button, Note, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { AtlasFigure } from "./AtlasFigure";
import { lower, movingLayers } from "./draw";
import { useAtlasLook } from "./look";
import { useQuizDone } from "./hooks";
import { percent, quizOrder } from "./study";
import type { AtlasFigure as Figure, AtlasSystem } from "./types";

export function Quiz({ system, figure, width, seed }: { system: AtlasSystem; figure: Figure; width: number; seed?: number }) {
  const [round, setRound] = useState(() => ({ seed: seed ?? Date.now(), only: [] as string[] }));
  const asked = useMemo(() => quizOrder(figure.parts, round.seed, round.only), [figure, round]);
  const [at, setAt] = useState(0);
  const [tapped, setTapped] = useState<string | null>(null);
  const [missed, setMissed] = useState<string[]>([]);
  const done = useQuizDone();
  const look = useAtlasLook();
  const hidden = useMemo(() => movingLayers(figure), [figure]);
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const part = asked[at];

  const again = (only: string[]) => {
    setRound({ seed: round.seed + 1, only });
    setAt(0); setTapped(null); setMissed([]);
    done.reset();
  };

  if (!part) {
    const score = asked.length - missed.length;
    const pct = percent(score, asked.length);
    const kept = done.data;
    return (
      <View style={[st.panel, { marginHorizontal: gutter, alignItems: "center", gap: 10 }]} testID="atlas-result">
        <Text style={st.title}>Your result</Text>
        <Ring pct={pct} />
        <Text style={st.score}>{`${score} of ${asked.length}`}</Text>
        {kept ? <Text style={text.muted}>{kept.new_best ? `${kept.percent}%: your best on this figure so far.` : `${kept.percent}%. Your best is ${kept.previous_best ?? kept.percent}%.`}</Text> : null}
        {done.isError ? <Note tone="warn" text="This result could not be saved to your progress." /> : null}
        <View style={{ alignSelf: "stretch", gap: 8, marginTop: 4 }}>
          {missed.length > 0 ? <Button kind="primary" label="Try the ones I missed" onPress={() => again(missed)} /> : null}
          <Button kind={missed.length > 0 ? "outline" : "primary"} icon="reset" label="Start again" onPress={() => again([])} />
        </View>
        <View style={{ alignSelf: "stretch", gap: 8, marginTop: 8 }}>
          {missed.length > 0 ? (
            <>
              <Text style={st.lead}>Go over the ones you missed:</Text>
              {figure.parts.filter((p) => missed.includes(p.id)).map((p) => (
                <Text key={p.id} style={st.body}><Text style={{ fontWeight: "800" }}>{`${p.name}. `}</Text>{p.note}</Text>
              ))}
            </>
          ) : <Text style={st.lead}>Every part right.</Text>}
        </View>
      </View>
    );
  }

  const tap = (id: string) => {
    if (tapped) return;
    setTapped(id);
    if (id !== part.id) setMissed((m) => [...m, part.id]);
  };
  const next = () => {
    setTapped(null);
    setAt(at + 1);
    if (at + 1 === asked.length) {
      done.mutate({ system_id: system.id, figure_id: figure.id, mode: "tap", score: asked.length - missed.length, total: asked.length,
        missed, content_version: system.version });
    }
  };
  const wrong = tapped && tapped !== part.id ? figure.parts.find((p) => p.id === tapped) : undefined;
  const answered = at + (tapped ? 1 : 0);
  const right = answered - missed.length;

  return (
    <View style={{ gap: 12 }}>
      <View style={[st.panel, { marginHorizontal: gutter }]} accessibilityLiveRegion="polite">
        <View style={st.head}>
          <Text style={text.small}>{`Question ${at + 1} of ${asked.length}`}</Text>
          <Text style={text.small}>{`${right} right · ${missed.length} missed`}</Text>
        </View>
        <View style={st.cells}>
          {asked.map((p, i) => {
            const answeredHere = i < at || (i === at && !!tapped);
            const colour = answeredHere ? (missed.includes(p.id) ? colors.danger : colors.ok) : i === at ? colors.gold : colors.well;
            return <View key={p.id} style={[st.cell, { backgroundColor: colour }]} />;
          })}
        </View>
        <Text style={st.ask} testID="atlas-ask">Tap the <Text style={{ fontWeight: "800" }}>{lower(part.name)}</Text>.</Text>
        {tapped ? (
          <View style={{ gap: 10 }}>
            <View style={[st.verdict, wrong ? st.bad : st.good]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name={wrong ? "x" : "check"} size={18} color={wrong ? colors.dangerFg : colors.okFg} />
                <Text style={[st.verdictTitle, { color: wrong ? colors.dangerFg : colors.okFg }]}>{wrong ? `Not quite: that is the ${lower(wrong.name)}.` : "Right."}</Text>
              </View>
              <Text style={st.body}>{part.note}</Text>
            </View>
            <Button kind="primary" icon="right" label={at + 1 === asked.length ? "See my result" : "Next"} onPress={next} testID="atlas-next" />
          </View>
        ) : <Text style={text.muted}>Tap the spot on the drawing where it is.</Text>}
      </View>
      {/* The drawing stands on its atlas theme's own stage (draw.ts), not the phone's scheme. */}
      <View style={[st.stage, { backgroundColor: look.stage.bg, borderColor: look.stage.border }, { marginHorizontal: gutter, padding: 8 }]}>
        <AtlasFigure figure={figure} hidden={hidden} marks="spots" right={tapped ? part.id : null} wrong={wrong?.id ?? null} onSelect={tap}
          label={`${figure.name}: tap a spot`} width={width - gutter * 2 - 16} />
      </View>
    </View>
  );
}

/** The score as a ring filled to it. */
function Ring({ pct }: { pct: number }) {
  const colors = useColors();
  const c = 2 * Math.PI * 52;
  const colour = pct >= 80 ? colors.ok : pct >= 50 ? colors.warn : colors.danger;
  return (
    <Svg width={120} height={120} viewBox="0 0 120 120" accessibilityLabel={`${pct} percent`}>
      <Circle cx={60} cy={60} r={52} fill="none" stroke={colors.well} strokeWidth={10} />
      <Circle cx={60} cy={60} r={52} fill="none" stroke={colour} strokeWidth={10} strokeLinecap="round"
        strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 60 60)" />
      <SvgText x={60} y={68} textAnchor="middle" fontFamily={Platform.select({ web: "system-ui, sans-serif", default: undefined })} fontSize={24} fontWeight="800" fill={colors.text}>{`${pct}%`}</SvgText>
    </Svg>
  );
}

const useSt = makeStyles((colors) => ({
  panel: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 },
  stage: { borderRadius: 16, borderWidth: 1 },
  head: { flexDirection: "row", justifyContent: "space-between" },
  cells: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  cell: { width: 14, height: 6, borderRadius: 3 },
  ask: { color: colors.text, fontSize: 19, lineHeight: 26 },
  verdict: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 6 },
  good: { backgroundColor: colors.okBg, borderColor: colors.okBd },
  bad: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBd },
  verdictTitle: { fontSize: 15.5, fontWeight: "800", flexShrink: 1 },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  title: { color: colors.text, fontSize: 19, fontWeight: "800" },
  score: { color: colors.text, fontSize: 22, fontWeight: "800" },
  lead: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
}));
