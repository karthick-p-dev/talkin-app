import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../../theme';
import { Sheet } from '../moments/Sheets';

export function EndRoomSheet({ onEnd, onCancel }: { onEnd: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  return (
    <Sheet testID="end-room-sheet" onClose={onCancel}>
      <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 6 }}>End this party?</Text>
      <Text style={{ color: colors.textMuted, fontSize: 14, marginBottom: 14 }}>Everyone is taken out and the party closes.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="End party for everyone" onPress={onEnd} style={[styles.wide, { backgroundColor: colors.danger }]}>
        <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 16 }}>End party</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} style={styles.wide}>
        <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>Cancel</Text>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wide: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
