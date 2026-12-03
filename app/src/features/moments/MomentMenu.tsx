import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Moment, REPORT_REASONS } from '../../api/moments';
import { useTheme } from '../../theme';
import { Icon, IconName } from '../../ui';
import { ConfirmDelete } from './Sheets';

interface Props {
  moment: Moment;
  onClose: () => void;
  onReport: (reason: string) => void;
  onDelete: () => void;
  onToggleComments: () => void;
}

const LABEL: Record<string, string> = { spam: 'Spam', rude: 'Rude or abusive', sexual: 'Sexual content', hate: 'Hate', other: 'Something else' };

export function MomentMenu({ moment, onClose, onReport, onDelete, onToggleComments }: Props) {
  const { colors } = useTheme();
  const [step, setStep] = useState<'menu' | 'reasons' | 'confirm'>('menu');
  const row = (icon: IconName, label: string, onPress: () => void, danger?: boolean) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.row, { borderColor: colors.glassBorder }]}>
      <Text style={{ color: danger ? colors.danger : colors.text, fontSize: 15 }}>{label}</Text>
      <Icon name={icon} size={18} color={danger ? colors.danger : colors.text} />
    </Pressable>
  );
  if (step === 'confirm') return <ConfirmDelete what="moment" onConfirm={onDelete} onCancel={onClose} />;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable testID="moment-menu-dim" accessibilityLabel="Close menu" style={styles.dim} onPress={onClose}>
        <Pressable accessible={false} style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View testID="moment-menu">
            {step === 'reasons' ? (
              <>
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600', marginBottom: 6 }}>Why are you reporting this?</Text>
                {REPORT_REASONS.map((r) => row('flag-outline', LABEL[r], () => onReport(r)))}
              </>
            ) : moment.mine ? (
              <>
                {row('chatbubble-outline', moment.commentsOff ? 'Turn on comments' : 'Turn off comments', onToggleComments)}
                {row('trash-outline', 'Delete', () => setStep('confirm'), true)}
              </>
            ) : (
              row('flag-outline', 'Report', () => setStep('reasons'), true)
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 28 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
