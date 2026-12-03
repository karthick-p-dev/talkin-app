import { ReactNode, useRef } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';

export const SWIPE_PX = 56;
export const isReplySwipe = (dx: number, dy: number) => dx >= SWIPE_PX && Math.abs(dy) < 30;

// Phones only: drag a bubble to the right and let go to reply. On web the menu's Reply is the way.
export function SwipeToReply({ children, onReply }: { children: ReactNode; onReply: () => void }) {
  const { colors } = useTheme();
  const x = useRef(new Animated.Value(0)).current;
  const cb = useRef(onReply);
  cb.current = onReply;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dx > 12 && Math.abs(g.dy) < 12,
      onPanResponderMove: (_e, g) => x.setValue(Math.max(0, Math.min(g.dx, 80))),
      onPanResponderRelease: (_e, g) => {
        if (isReplySwipe(g.dx, g.dy)) cb.current();
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;
  if (Platform.OS === 'web') return <>{children}</>;
  return (
    <View>
      <Animated.View style={[styles.hint, { opacity: x.interpolate({ inputRange: [0, SWIPE_PX], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
        <Icon name="arrow-undo-outline" size={18} color={colors.textMuted} />
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }] }}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ hint: { position: 'absolute', left: 4, top: 0, bottom: 0, justifyContent: 'center' } });
