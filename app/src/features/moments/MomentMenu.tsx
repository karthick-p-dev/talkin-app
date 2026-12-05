import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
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


export function MomentMenu({ moment, onClose, onReport, onDelete, onToggleComments }: Props) {
  const { colors } = useTheme();
  const t = useT();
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
      <Pressable testID="moment-menu-dim" accessibilityLabel={t('moments.menu.close')} style={styles.dim} onPress={onClose}>
        <Pressable accessible={false} style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View testID="moment-menu">
            {step === 'reasons' ? (
              <>
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600', marginBottom: 6 }}>{t('moments.menu.why')}</Text>
                {REPORT_REASONS.map((r) => row('flag-outline', t(`moments.menu.reason.${r}`), () => onReport(r)))}
              </>
            ) : moment.mine ? (
              <>
                {row('chatbubble-outline', moment.commentsOff ? t('moments.menu.commentsOn') : t('moments.menu.commentsOff'), onToggleComments)}
                {row('trash-outline', t('moments.menu.delete'), () => setStep('confirm'), true)}
              </>
            ) : (
              row('flag-outline', t('moments.menu.report'), () => setStep('reasons'), true)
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
