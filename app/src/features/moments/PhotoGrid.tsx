import { Image, Pressable, StyleSheet, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { MomentPhoto } from '../../api/moments';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';

interface Props {
  api: ApiClient;
  photos: MomentPhoto[];
  onOpen: (index: number) => void;
}

const GAP = 3;

// 1 photo full width, 2 side by side, 3 one big and two small, 4 in 2x2.
export function PhotoGrid({ api, photos, onOpen }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const shown = photos.slice(0, 4);
  if (shown.length === 0) return null;
  const cell = (i: number, style: object) => (
    <Pressable key={shown[i].id} accessibilityRole="imagebutton" accessibilityLabel={t('moments.photo', { n: i + 1 })} onPress={() => onOpen(i)} style={[{ backgroundColor: colors.fill, overflow: 'hidden' }, style]}>
      <Image source={{ uri: api.url(shown[i].url) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </Pressable>
  );
  let body;
  if (shown.length === 1) {
    const p = shown[0];
    const ratio = p.width > 0 && p.height > 0 ? Math.min(1.5, Math.max(0.75, p.width / p.height)) : 4 / 3;
    body = cell(0, { width: '100%', aspectRatio: ratio });
  } else if (shown.length === 2) {
    body = (
      <View style={[styles.row, { aspectRatio: 2 }]}>
        {cell(0, { flex: 1 })}
        {cell(1, { flex: 1 })}
      </View>
    );
  } else if (shown.length === 3) {
    body = (
      <View style={[styles.row, { aspectRatio: 1.5 }]}>
        {cell(0, { flex: 2 })}
        <View style={{ flex: 1, gap: GAP }}>
          {cell(1, { flex: 1 })}
          {cell(2, { flex: 1 })}
        </View>
      </View>
    );
  } else {
    body = (
      <View style={{ gap: GAP, aspectRatio: 1 }}>
        <View style={[styles.row, { flex: 1 }]}>
          {cell(0, { flex: 1 })}
          {cell(1, { flex: 1 })}
        </View>
        <View style={[styles.row, { flex: 1 }]}>
          {cell(2, { flex: 1 })}
          {cell(3, { flex: 1 })}
        </View>
      </View>
    );
  }
  return (
    <View testID="photo-grid" style={styles.wrap}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 14, overflow: 'hidden', marginTop: 8 },
  row: { flexDirection: 'row', gap: GAP },
});
