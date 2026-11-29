// The drawings in one written answer: a thumbnail each, Add a drawing, and
// the pad (DrawPad) to draw or change one. Where they are kept is the
// caller's: an exam's outbox, an assignment's API calls, or nowhere but the
// phone for Prep theory. A thumbnail is drawn from the strokes, so a
// drawing still waiting in the outbox shows as well as one saved, and the
// student's own drawings cost no download.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";

import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { DrawingSvg } from "./DrawingSvg";
import { DrawPad } from "./DrawPad";
import type { LocalDrawing } from "./local";
import { drawingKey, PAGE_H, PAGE_W, type Drawing } from "./model";

export type { LocalDrawing } from "./local";

const THUMB = 136;

export function Drawings({ items, max, disabled, picture, onSave, onRemove, testIDPrefix = "drawing" }: {
  items: readonly LocalDrawing[];
  max: number;
  /** Read only: after the attempt, once marked, or for a parent. */
  disabled?: boolean;
  /** Whether a PNG is made on Done (see DrawPad). */
  picture: boolean;
  onSave?: (key: string, drawing: Drawing, png: string | null) => void;
  onRemove?: (key: string) => void;
  testIDPrefix?: string;
}) {
  const colors = useColors();
  const st = useSt();
  const [editing, setEditing] = useState<{ key: string; drawing: Drawing | null } | null>(null);
  if (disabled && items.length === 0) return null;
  return (
    <View style={st.wrap} testID={`${testIDPrefix}s`}>
      {items.length > 0 ? (
        <View style={st.row}>
          {items.map((d, i) => (
            <View key={d.key} style={st.thumb}>
              <Pressable disabled={disabled || !d.drawing} onPress={() => setEditing({ key: d.key, drawing: d.drawing })}
                accessibilityRole={disabled ? "image" : "button"} accessibilityLabel={disabled ? `Drawing ${i + 1}` : `Change drawing ${i + 1}`}
                testID={`${testIDPrefix}-${i}`}>
                {d.drawing ? <DrawingSvg drawing={d.drawing} width={THUMB} />
                  : d.url ? <Image source={{ uri: d.url }} style={{ width: THUMB, height: (THUMB * PAGE_H) / PAGE_W }} contentFit="contain" accessibilityLabel={`Drawing ${i + 1}`} />
                  : null}
              </Pressable>
              {!disabled && onRemove ? (
                <Pressable onPress={() => onRemove(d.key)} hitSlop={8} style={st.remove} accessibilityRole="button" accessibilityLabel={`Remove drawing ${i + 1}`}
                  testID={`${testIDPrefix}-remove-${i}`}>
                  <Icon name="trash" size={16} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {!disabled && items.length < max ? (
        <Button small icon="pencil" label="Add a drawing" onPress={() => setEditing({ key: drawingKey(), drawing: null })}
          style={{ alignSelf: "flex-start" }} testID={`${testIDPrefix}-add`} />
      ) : null}
      {editing ? (
        <DrawPad open initial={editing.drawing} picture={picture} onCancel={() => setEditing(null)}
          onDone={(drawing, png) => { onSave?.(editing.key, drawing, png); setEditing(null); }} />
      ) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  wrap: { gap: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  // A drawing's thumbnail is on its paper, white in both schemes (DrawPad).
  thumb: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 8, overflow: "hidden", backgroundColor: colors.paper },
  remove: {
    position: "absolute", top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center",
  },
}));
