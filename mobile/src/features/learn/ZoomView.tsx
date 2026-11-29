// A picture opened large over everything, black around it: a lesson's
// pictures (ReadingView), a lesson picture the tutor showed (TutorParts),
// a question's picture (QuestionImage), the library's cover, and a
// practical's labelled apparatus (PracticalParts, through ZoomFrame). One
// frame, so a picture opens and closes the same way wherever it is tapped.
//
// It closes four ways, because a learner reaches for whichever is nearest:
// the round ✕ at the top right, a tap on the dark around the picture, a
// swipe down, and the phone's Back (Android, through the Modal's
// onRequestClose). The ✕ used to sit in the status bar on iPhones (the
// Modal is its own native window, and the SafeAreaView inside it read no
// top inset), small and with nothing behind it, so it was hard to hit and
// lost on a white picture. Now the frame takes the insets from the app's
// own SafeAreaProvider, which React context carries into the Modal, and the
// button is a 48 pt dark disc below them.
//
// Two fingers pinch the picture larger (up to MAX_ZOOM) about the point
// between them, one finger then moves it about, and a double tap zooms in
// at the tap or back out. The swipe down closes only at the picture's own
// size. The dark is solid black, so the question under it does not show
// through (iPhone test, 2026-11-21: the pinch did nothing and the page
// showed through the 94% black).
//
// The gestures are React Native's own responder events: the app has no
// gesture library, and these few moves are not worth adding one.
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent, type LayoutChangeEvent,
} from "react-native";
import { Modal } from "@/components/Modal";
import { Image } from "expo-image";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";

/** alt is for screen readers alone; caption, when given, is drawn under
 * the picture. A lesson's alt text is a long description (up to fifteen
 * lines) and lay over 40% of the picture when it was drawn as the caption
 * (walkthrough 2026-11-16), so the two are kept apart. */
export type Zoomed = { uri: string; alt: string; caption?: string; headers?: Record<string, string> };

/** The room the picture has: the frame between the ✕ row and the caption. */
export type Room = { width: number; height: number };

// A drag further than this, or a flick faster than FLICK (pt per ms), closes.
const SWIPE_CLOSE = 120;
const FLICK = 0.8;
// The ✕ row's height (48 pt button and 8 above), and a caption's guessed
// height, for the room before the first layout measures it.
const BAR = 56;
const CAPTION_GUESS = 90;
// The native driver animates off the JavaScript thread on the phones; the
// web build has no native side and warns if asked for it.
const NATIVE = Platform.OS !== "web";

/** The largest box of the picture's shape (width over height) that fits the
 * room. Pure, for the tests. Before the picture has loaded its shape is not
 * known, so it takes the whole room. */
export function fitPicture(room: Room, ratio: number | null): Room {
  if (!ratio || !(ratio > 0) || room.width <= 0 || room.height <= 0) return room;
  const width = Math.min(room.width, room.height * ratio);
  return { width: Math.round(width), height: Math.round(width / ratio) };
}

/** The most a picture is enlarged. */
export const MAX_ZOOM = 5;
/** A double tap's zoom. */
const TAP_ZOOM = 2.5;
/** Two taps closer than this (ms) are a double tap. */
const DOUBLE_TAP = 280;

/** How the picture is drawn: enlarged `scale` times about its centre, then
 * moved by x and y. */
export type Zoom = { scale: number; x: number; y: number };
const unzoomed: Zoom = { scale: 1, x: 0, y: 0 };

/** The zoom a pinch has reached: it began at `start` with the fingers
 * `from` apart, their midpoint at `mid0` (from the frame's centre), and now
 * they are `to` apart about `mid`. The point that was under the fingers
 * stays under them; the scale is kept from 1 to MAX_ZOOM and the picture
 * within reach (clampZoom). Pure. */
export function pinchZoom(start: Zoom, from: number, to: number, mid0: { x: number; y: number }, mid: { x: number; y: number }, room: Room): Zoom {
  if (!(from > 0) || !(to > 0)) return start;
  const scale = Math.min(MAX_ZOOM, Math.max(1, start.scale * (to / from)));
  // The picture's own point under the fingers when the pinch began.
  const px = (mid0.x - start.x) / start.scale;
  const py = (mid0.y - start.y) / start.scale;
  return clampZoom({ scale, x: mid.x - px * scale, y: mid.y - py * scale }, room);
}

/** A zoom with its picture kept over the room: moved no further than its
 * enlarged edges reach, and centred at its own size. Pure. */
export function clampZoom(z: Zoom, room: Room): Zoom {
  const reach = (side: number) => Math.max(0, ((z.scale - 1) * side) / 2);
  const keep = (v: number, side: number) => Math.min(reach(side), Math.max(-reach(side), v));
  return z.scale <= 1 ? unzoomed : { scale: z.scale, x: keep(z.x, room.width), y: keep(z.y, room.height) };
}

/** A double tap at `at` (from the frame's centre): in, about that point,
 * or back out when already enlarged. Pure. */
export function doubleTapZoom(z: Zoom, at: { x: number; y: number }, room: Room): Zoom {
  if (z.scale > 1.01) return unzoomed;
  return clampZoom({ scale: TAP_ZOOM, x: -at.x * (TAP_ZOOM - 1), y: -at.y * (TAP_ZOOM - 1) }, room);
}

/** Whether a drag is the start of a swipe down: mostly downward, past a
 * tap's wobble. A sideways slip or a tap is left to the picture. Pure. */
export function isSwipeDown(dx: number, dy: number): boolean {
  return dy > 10 && dy > Math.abs(dx) * 1.5;
}

/** Whether a finished swipe closes: far enough, or flicked fast. Pure. */
export function swipeCloses(dy: number, vy: number): boolean {
  return dy > SWIPE_CLOSE || vy > FLICK;
}

/** The frame on its own, for a picture that is more than one image (the
 * apparatus with its labels laid over it). `children` draws the picture for
 * the room it has; a tap on what it draws is kept, a tap anywhere else in the
 * frame closes it. */
export function ZoomFrame({ visible, onClose, caption, children }: {
  visible: boolean; onClose: () => void; caption?: string; children: (room: Room) => ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent testID="zoom-modal">
      {visible ? <Frame onClose={onClose} caption={caption}>{children}</Frame> : null}
    </Modal>
  );
}

// Mounted only while open, so the drag starts from rest each time.
function Frame({ onClose, caption, children }: { onClose: () => void; caption?: string; children: (room: Room) => ReactNode }) {
  // The app's insets (null only in a test rendered without the provider,
  // where there is no notch to keep clear of).
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0, left: 0, right: 0 };
  const win = useWindowDimensions();
  // Measured on the first layout; until then a close estimate from the
  // window, so the picture is drawn in the first frame, not one later.
  const [measured, setMeasured] = useState<Room | null>(null);
  const room = measured ?? {
    width: win.width - insets.left - insets.right,
    height: Math.max(0, win.height - insets.top - insets.bottom - BAR - (caption ? CAPTION_GUESS : 0)),
  };
  const [drag] = useState(() => new Animated.Value(0));
  // A swipe that closes marks the frame as leaving and the effect below
  // calls the onClose of the moment, which is new with each render of the
  // screen behind (the tutor's answer streaming in, say).
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { if (leaving) onClose(); }, [leaving, onClose]);

  // The picture's zoom, drawn by three animated values and kept in a ref
  // for the responder, which is made once.
  const [anim] = useState(() => ({ scale: new Animated.Value(1), x: new Animated.Value(0), y: new Animated.Value(0) }));
  const zoomed = useRef<Zoom>(unzoomed);
  const roomRef = useRef(room);
  useEffect(() => { roomRef.current = room; });
  // The room's centre on the screen, which pinches and taps are measured from.
  const centre = () => ({ x: insets.left + roomRef.current.width / 2, y: insets.top + BAR + roomRef.current.height / 2 });
  const setZoom = (z: Zoom, animated = false) => {
    zoomed.current = z;
    if (animated) {
      Animated.parallel([
        Animated.spring(anim.scale, { toValue: z.scale, useNativeDriver: NATIVE, bounciness: 0 }),
        Animated.spring(anim.x, { toValue: z.x, useNativeDriver: NATIVE, bounciness: 0 }),
        Animated.spring(anim.y, { toValue: z.y, useNativeDriver: NATIVE, bounciness: 0 }),
      ]).start();
    } else {
      anim.scale.setValue(z.scale);
      anim.x.setValue(z.x);
      anim.y.setValue(z.y);
    }
  };
  // What the gesture under way is doing, and where it began.
  const g0 = useRef<{ mode: "swipe" | "pinch" | "pan"; zoom: Zoom; from: number; mid0: { x: number; y: number }; dx: number; dy: number } | null>(null);
  const fingers = (e: GestureResponderEvent) => {
    const t = e.nativeEvent.touches;
    const c = centre();
    if (t.length < 2) return null;
    const a = t[0]!, b = t[1]!;
    return { d: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), mid: { x: (a.pageX + b.pageX) / 2 - c.x, y: (a.pageY + b.pageY) / 2 - c.y } };
  };

  // Where the first finger went down and how fast it is moving: the drag
  // and flick that PanResponder would measure, kept here so the handlers
  // below read only refs, when a touch comes, never while rendering.
  const track = useRef({ x0: 0, y0: 0, y: 0, t: 0, vy: 0 });
  const moveOf = (e: GestureResponderEvent) => {
    const n = e.nativeEvent;
    const k = track.current;
    const dt = Math.max(1, n.timestamp - k.t);
    if (n.touches.length <= 1) { k.vy = (n.pageY - k.y) / dt; k.y = n.pageY; k.t = n.timestamp; }
    return { dx: n.pageX - k.x0, dy: n.pageY - k.y0, n: n.touches.length, vy: k.vy };
  };
  const gestures = {
    onStartShouldSetResponderCapture: (e: GestureResponderEvent) => {
      const n = e.nativeEvent;
      if (n.touches.length <= 1) track.current = { x0: n.pageX, y0: n.pageY, y: n.pageY, t: n.timestamp, vy: 0 };
      return false;
    },
    // Capture, so a drag that starts on the picture (which keeps taps) still
    // reaches the frame: two fingers always (a pinch); one finger moves an
    // enlarged picture, or, at its own size, only a mostly-downward drag
    // (the swipe that closes), so a sideways slip or a tap is left alone.
    onMoveShouldSetResponderCapture: (e: GestureResponderEvent) => {
      const g = moveOf(e);
      return g.n >= 2 || (zoomed.current.scale > 1 ? Math.hypot(g.dx, g.dy) > 4 : isSwipeDown(g.dx, g.dy));
    },
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const g = moveOf(e);
      g0.current = { mode: g.n >= 2 ? "pinch" : zoomed.current.scale > 1 ? "pan" : "swipe", zoom: zoomed.current, from: 0, mid0: { x: 0, y: 0 }, dx: g.dx, dy: g.dy };
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const s = g0.current;
      if (!s) return;
      const g = moveOf(e);
      const two = fingers(e);
      if (two && (s.mode !== "pinch" || !(s.from > 0))) {
        // A pinch begins (or a second finger joins a drag): from here.
        drag.setValue(0);
        g0.current = { ...s, mode: "pinch", zoom: zoomed.current, from: two.d, mid0: two.mid };
        return;
      }
      if (!two && s.mode === "pinch") {
        // One finger lifted: the other moves the picture on from here.
        g0.current = { ...s, mode: "pan", zoom: zoomed.current, dx: g.dx, dy: g.dy };
        return;
      }
      if (s.mode === "pinch" && two) setZoom(pinchZoom(s.zoom, s.from, two.d, s.mid0, two.mid, roomRef.current));
      else if (s.mode === "pan") setZoom(clampZoom({ ...s.zoom, x: s.zoom.x + g.dx - s.dx, y: s.zoom.y + g.dy - s.dy }, roomRef.current));
      else drag.setValue(Math.max(0, g.dy));
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      const s = g0.current;
      g0.current = null;
      if (s?.mode === "swipe") {
        const g = moveOf(e);
        if (swipeCloses(g.dy, g.vy)) setLeaving(true);
        else Animated.spring(drag, { toValue: 0, useNativeDriver: NATIVE, bounciness: 4 }).start();
        return;
      }
      // A pinch let go of just above the picture's own size settles back to it.
      if (zoomed.current.scale < 1.05) setZoom(unzoomed, true);
    },
    onResponderTerminate: () => {
      g0.current = null;
      Animated.spring(drag, { toValue: 0, useNativeDriver: NATIVE }).start();
    },
  };

  // Two taps on the picture in quick succession zoom in there, or back out.
  const lastTap = useRef(0);
  const tapped = (e: GestureResponderEvent) => {
    const now = e.nativeEvent.timestamp || Date.now();
    if (now - lastTap.current < DOUBLE_TAP) {
      lastTap.current = 0;
      const c = centre();
      setZoom(doubleTapZoom(zoomed.current, { x: e.nativeEvent.pageX - c.x, y: e.nativeEvent.pageY - c.y }, roomRef.current), true);
    } else lastTap.current = now;
  };

  // The black thins as the picture is dragged down, so the swipe shows it
  // will close before the finger lifts.
  const fade = drag.interpolate({ inputRange: [0, 300], outputRange: [1, 0.35], extrapolate: "clamp" });
  const onRoom = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMeasured((r) => (r && r.width === width && r.height === height ? r : { width, height }));
  };

  return (
    <View style={st.fill} {...gestures} testID="zoom-view">
      <Animated.View style={[StyleSheet.absoluteFill, st.black, { opacity: fade }]} />
      {/* The dark itself: a tap anywhere not on the picture or the ✕ closes.
          Hidden from VoiceOver and TalkBack, which have the ✕. */}
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} testID="zoom-backdrop"
        accessible={false} importantForAccessibility="no" />
      <Animated.View pointerEvents="box-none" testID="zoom-safe"
        style={[st.fill, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
          { transform: [{ translateY: drag }] }]}>
        <View style={st.bar} pointerEvents="box-none">
          <Pressable onPress={onClose} style={({ pressed }) => [st.close, pressed && st.closePressed]}
            accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} testID="zoom-close">
            <Icon name="x" color="#fff" size={26} />
          </Pressable>
        </View>
        <View style={st.room} onLayout={onRoom} pointerEvents="box-none">
          {/* Claims the touch, so a tap on the picture (to look closer) does
              not fall through to the dark and close it. */}
          <Animated.View onStartShouldSetResponder={() => true} onResponderRelease={tapped} testID="zoom-picture"
            style={{ transform: [{ translateX: anim.x }, { translateY: anim.y }, { scale: anim.scale }] }}>{children(room)}</Animated.View>
        </View>
        {caption ? <Text style={st.caption} pointerEvents="none">{caption}</Text> : null}
      </Animated.View>
    </View>
  );
}

export function ZoomView({ zoom, onClose }: { zoom: Zoomed | null; onClose: () => void }) {
  return (
    <ZoomFrame visible={!!zoom} onClose={onClose} caption={zoom?.caption}>
      {(room) => (zoom ? <ZoomImage zoom={zoom} room={room} /> : null)}
    </ZoomFrame>
  );
}

// The picture at the size of its own shape, so the dark beside it is the
// backdrop (a tap closes) and not the image's letterbox (would keep the tap).
function ZoomImage({ zoom, room }: { zoom: Zoomed; room: Room }) {
  const [ratio, setRatio] = useState<number | null>(null);
  return (
    <Image source={{ uri: zoom.uri, headers: zoom.headers }} style={fitPicture(room, ratio)} contentFit="contain" accessibilityLabel={zoom.alt}
      onLoad={(e) => { if (e.source.width > 0 && e.source.height > 0) setRatio(e.source.width / e.source.height); }} />
  );
}

// A photo viewer: black around the picture in both schemes, as every phone's
// is, so the colours here are fixed and do not follow the theme.
const st = StyleSheet.create({
  fill: { flex: 1 },
  // Solid: at 94% the question under it showed through.
  black: { backgroundColor: "#000" },
  bar: { height: BAR, flexDirection: "row", justifyContent: "flex-end", alignItems: "flex-end", paddingHorizontal: 12 },
  // 48 pt, over Apple's 44 pt least, with 12 more of slop round it; a dark
  // disc with a light ring so it reads on a white table or a black photo.
  close: {
    width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(32,32,32,0.85)", borderWidth: 1, borderColor: "rgba(255,255,255,0.35)",
  },
  closePressed: { backgroundColor: "rgba(80,80,80,0.95)" },
  room: { flex: 1, alignItems: "center", justifyContent: "center" },
  caption: { color: "#e6ece9", textAlign: "center", paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, lineHeight: 21 },
});
