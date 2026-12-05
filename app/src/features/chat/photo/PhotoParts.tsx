import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { Icon, IconName } from '../../../ui';
import { PhotoSource, PickedPhoto } from './chatPhoto';

// The small bottom menu behind the + button (screen 9).
export function PlusMenu({ onPick, onClose }: { onPick: (s: PhotoSource) => void; onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const row = (icon: IconName, label: string, on: () => void) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={on} style={[styles.opt, { borderColor: colors.glassBorder }]}>
      <Icon name={icon} size={22} />
      <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{label}</Text>
      <Icon name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
  return (
    <Pressable accessibilityLabel={t('chat.closeMenu')} onPress={onClose} style={styles.backdrop}>
      <View testID="plus-menu" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
        <View style={[styles.grab, { backgroundColor: colors.glassBorder }]} />
        {row('camera-outline', t('chat.camera'), () => onPick('camera'))}
        {row('image-outline', t('chat.photoLibrary'), () => onPick('library'))}
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.cancel')} onPress={onClose} style={[styles.opt, { justifyContent: 'center', borderBottomWidth: 0 }]}>
          <Text style={{ color: colors.textMuted, fontSize: 17 }}>{t('chat.cancel')}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

// Shown when the camera or the photos are refused.
export function PhotoDeniedCard({ source, onClose }: { source: PhotoSource; onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const text = source === 'camera' ? t('chat.photoDenied.camera') : t('chat.photoDenied.library');
  return (
    <View testID="photo-denied" style={[styles.denied, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
      <Icon name={source === 'camera' ? 'camera-outline' : 'image-outline'} size={20} color={colors.textMuted} />
      <Text style={{ color: colors.text, fontSize: 13, flex: 1 }}>{text}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('chat.openSettings')} onPress={() => Linking.openSettings().catch(() => {})} style={[styles.open, { backgroundColor: colors.accent }]}>
        <Text style={{ color: colors.onAccent, fontSize: 13, fontWeight: '600' }}>{t('chat.openSettings')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('chat.close')} onPress={onClose} hitSlop={8}>
        <Icon name="close" size={18} />
      </Pressable>
    </View>
  );
}

// Full-screen look at the photo before it is sent. No caption yet.
export function PhotoPreview({ photo, onSend, onCancel }: { photo: PickedPhoto; onSend: () => void; onCancel: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="photo-preview" style={[styles.preview, { backgroundColor: colors.surface }]}>
      <View style={styles.previewTop}>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{t('chat.sendPhoto')}</Text>
      </View>
      <Image testID="photo-preview-image" accessibilityLabel={t('chat.photoToSend')} source={{ uri: photo.uri }} style={styles.previewImage} resizeMode="contain" />
      <View style={styles.previewBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.cancel')} onPress={onCancel} style={[styles.btn, { backgroundColor: colors.fill }]}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{t('chat.cancel')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.send')} onPress={onSend} style={[styles.btn, { backgroundColor: colors.accent }]}>
          <Icon name="arrow-up" size={18} color={colors.onAccent} />
          <Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: '600' }}>{t('chat.send')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.25)', zIndex: 20, elevation: 20 },
  sheet: { margin: 12, marginBottom: 24, borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  grab: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 8 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth },
  denied: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 6, padding: 10, borderRadius: 16, borderWidth: 1 },
  open: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  preview: { ...StyleSheet.absoluteFillObject, zIndex: 30, elevation: 30 },
  previewTop: { alignItems: 'center', paddingTop: 52, paddingBottom: 12 },
  previewImage: { flex: 1, marginHorizontal: 12 },
  previewBar: { flexDirection: 'row', gap: 12, padding: 16, paddingBottom: 34 },
  btn: { flex: 1, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
