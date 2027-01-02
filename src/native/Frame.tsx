import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

const INK = '#1C1626';
const WHITE = '#FFFFFF';
/** The papers of the city: what the ball pulls behind it and the rings that run out of a read code. */
const PAPERS = ['#FF6F43', '#FF9CC9', '#AB9BFF', '#5CC3F8', '#BAEA4A'];

/** Where the middle of the window is, as a part of the height. */
export const MIDDLE = 0.52;
/** The corner of the window, and how much further out its edge marks run, as a part of the window. */
const ROUND = 0.22;
const OUTER = 1.07;
const LINE = 9;
const BALL = 19;
/** One way of the ball round the window. */
const LAP = 2800;

export interface Spot { x: number; y: number; scale: number }

/** The place of the window before the picture comes. */
export const Plate = ({ size }: { size: number }) => <View style={[styles.plate, { width: size, height: size, borderRadius: size * ROUND }]} />;

/** Coloured glass round the window: one plain border that just reaches the corners of the phone. */
export function Glass({ size, width, height, colour }: { size: number; width: number; height: number; colour: string }) {
  const straight = size / 2 - size * ROUND;
  const border = Math.ceil(Math.hypot(width / 2 - straight, height * Math.max(MIDDLE, 1 - MIDDLE) - straight) - size * ROUND) + 2;
  return <View style={[styles.glass, { width: size + 2 * border, height: size + 2 * border, borderWidth: border, borderRadius: border + size * ROUND, borderColor: colour }]} />;
}

export function Corners({ size: window }: { size: number }) {
  const size = window * OUTER;
  const side = size * 0.335 + LINE / 2;
  const box = { width: side, height: side };
  return (
    <View style={{ width: size + LINE, height: size + LINE }}>
      {CORNERS.map(({ round, ...corner }, i) => <View key={i} style={[styles.corner, box, corner, { [round]: size * ROUND + LINE / 2 }]} />)}
      {(['top', 'bottom'] as const).flatMap((y) => (['left', 'right'] as const).flatMap((x) => [
        <View key={`${y}${x}-`} style={[styles.end, { [y]: 0, [x]: side - LINE / 2 }]} />,
        <View key={`${y}${x}|`} style={[styles.end, { [y]: side - LINE / 2, [x]: 0 }]} />,
      ]))}
    </View>
  );
}

const STEPS = 54;
/** The way round the window in steps of equal length. */
function wayRound(size: number): { x: number; y: number }[] {
  const r = size * ROUND;
  const side = size - 2 * r;
  const quarter = side + (Math.PI / 2) * r;
  return Array.from({ length: STEPS }, (_, i) => {
    const s = (i / STEPS) * 4 * quarter;
    const turn = Math.min(3, Math.floor(s / quarter));
    const rest = s - turn * quarter;
    const bow = Math.max(0, rest - side) / r;
    // One side and its corner, as if it were the top one; the others are the same, turned.
    const x = -side / 2 + Math.min(rest, side) + r * Math.sin(bow);
    const y = -size / 2 + r * (1 - Math.cos(bow));
    const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn]!;
    return { x: x * cos! - y * sin!, y: x * sin! + y * cos! };
  });
}

/** The ball of the welcome, and a dot of every paper behind it: six round views on one clock of the phone. */
export function Ball({ size }: { size: number }) {
  const lap = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(lap, { toValue: 1, duration: LAP, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [lap]);

  const dots = useMemo(() => {
    const way = wayRound(size * OUTER);
    const inputRange = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
    return [INK, ...PAPERS].map((colour, n) => {
      const wide = n ? BALL - 2 - n * 2 : BALL;
      const at = inputRange.map((_, i) => way[(i - n + STEPS) % STEPS]!);
      return {
        colour,
        look: { width: wide, height: wide, borderRadius: wide / 2, backgroundColor: colour },
        transform: [
          { translateX: lap.interpolate({ inputRange, outputRange: at.map(({ x }) => x) }) },
          { translateY: lap.interpolate({ inputRange, outputRange: at.map(({ y }) => y) }) },
        ],
      };
    }).reverse();
  }, [lap, size]);
  return <>{dots.map(({ colour, look, transform }) => <Animated.View key={colour} style={[styles.piece, look, { transform }]} />)}</>;
}

/** Runs out of a code that has been read. Made only then. */
export function Rings({ size, ms }: { size: number; ms: number }) {
  const burst = useRef(new Animated.Value(0)).current;
  useEffect(() => Animated.timing(burst, { toValue: 1, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(), [burst, ms]);
  return (
    <>
      {PAPERS.map((colour, n) => {
        const from = n * 0.08;
        const to = from + 0.68;
        return (
          <Animated.View
            key={colour}
            style={[styles.piece, {
              width: size * OUTER + LINE,
              height: size * OUTER + LINE,
              borderRadius: size * OUTER * ROUND + LINE / 2,
              borderWidth: LINE,
              borderColor: colour,
              opacity: burst.interpolate({ inputRange: [from, from + 0.01, from + 0.48, to], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
              transform: [{ scale: burst.interpolate({ inputRange: [from, to], outputRange: [1, 1.5 + n * 0.42], extrapolate: 'clamp' }) }],
            }]}
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  plate: { backgroundColor: INK },
  /**
   * `overflow`, here and below: only a view that clips gets its border from the graphics chip (`invalidateLayer` in
   * RCTViewComponentView.mm). Any other is painted by the processor into a picture as big as its border.
   */
  glass: { position: 'absolute', opacity: 0.3, overflow: 'hidden' },
  piece: { position: 'absolute', overflow: 'hidden' },
  corner: { position: 'absolute', borderColor: WHITE },
  end: { position: 'absolute', width: LINE, height: LINE, borderRadius: LINE / 2, backgroundColor: WHITE },
});

const CORNERS = [
  { top: 0, left: 0, borderTopWidth: LINE, borderLeftWidth: LINE, round: 'borderTopLeftRadius' },
  { top: 0, right: 0, borderTopWidth: LINE, borderRightWidth: LINE, round: 'borderTopRightRadius' },
  { bottom: 0, left: 0, borderBottomWidth: LINE, borderLeftWidth: LINE, round: 'borderBottomLeftRadius' },
  { bottom: 0, right: 0, borderBottomWidth: LINE, borderRightWidth: LINE, round: 'borderBottomRightRadius' },
] as const;
