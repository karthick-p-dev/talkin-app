import { useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

interface Props {
  bars: number[];
  /** 0 to 1: how much of the wave is already played. */
  progress: number;
  color: string;
  height?: number;
  onSeek?: (fraction: number) => void;
}

// Played bars are solid, the rest are faded. Dragging on it seeks.
export function Wave({ bars, progress, color, height = 24, onSeek }: Props) {
  const box = useRef<View>(null);
  const geo = useRef({ x: 0, w: 1 });
  const seek = useRef(onSeek);
  seek.current = onSeek;
  const at = (pageX: number) => seek.current?.(Math.min(1, Math.max(0, (pageX - geo.current.x) / geo.current.w)));
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !!seek.current,
      onMoveShouldSetPanResponder: () => !!seek.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const px = e.nativeEvent.pageX;
        box.current?.measureInWindow((x, _y, w) => {
          geo.current = { x, w: w || 1 };
          at(px);
        });
      },
      onPanResponderMove: (e) => at(e.nativeEvent.pageX),
    }),
  ).current;
  const played = progress * bars.length;
  return (
    <View ref={box} testID="voice-wave" collapsable={false} {...pan.panHandlers} style={[styles.wave, { height }]}>
      {bars.map((b, i) => (
        <View key={i} testID={i < played ? 'wave-bar-played' : 'wave-bar'} style={[styles.bar, { height: `${Math.round(b * 100)}%`, backgroundColor: color, opacity: i < played ? 1 : 0.35 }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 },
  bar: { flex: 1, borderRadius: 2 },
});
