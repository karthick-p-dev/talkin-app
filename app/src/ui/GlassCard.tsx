import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../theme';

interface Props {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function GlassCard({ children, style }: Props) {
  const { colors, radius, spacing, blur, shadow, scheme } = useTheme();
  return (
    <View
      testID="glass-card"
      style={[
        styles.base,
        shadow,
        { borderRadius: radius.card, borderColor: colors.glassBorder, backgroundColor: colors.glass },
        style,
      ]}
    >
      <BlurView intensity={blur.intensity} tint={scheme} style={StyleSheet.absoluteFill} />
      <View style={{ padding: spacing.lg }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
