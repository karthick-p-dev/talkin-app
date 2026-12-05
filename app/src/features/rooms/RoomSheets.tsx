import { Pressable, StyleSheet, Text } from 'react-native';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Sheet } from '../moments/Sheets';

export function EndRoomSheet({ onEnd, onCancel }: { onEnd: () => void; onCancel: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Sheet testID="end-room-sheet" onClose={onCancel}>
      <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 6 }}>{t('rooms.endSheet.title')}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 14, marginBottom: 14 }}>{t('rooms.endSheet.body')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.endSheet.everyone')} onPress={onEnd} style={[styles.wide, { backgroundColor: colors.danger }]}>
        <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 16 }}>{t('rooms.endSheet.end')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.cancel')} onPress={onCancel} style={styles.wide}>
        <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>{t('common.cancel')}</Text>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wide: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
