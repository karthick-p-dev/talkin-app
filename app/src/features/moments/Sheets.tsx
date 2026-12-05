import { ReactNode, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Icon, IconName } from '../../ui';

export function Sheet({ testID, onClose, children }: { testID: string; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable testID={`${testID}-dim`} accessibilityLabel={t('common.close')} style={styles.dim} onPress={onClose}>
        <Pressable accessible={false} style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View testID={testID}>
            <View style={[styles.grab, { backgroundColor: colors.glassBorder }]} />
            {children}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Wide({ label, onPress, danger, quiet }: { label: string; onPress: () => void; danger?: boolean; quiet?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.btn, { backgroundColor: quiet ? 'transparent' : danger ? colors.danger : colors.accent }]}
    >
      <Text style={{ color: quiet ? colors.text : danger ? '#FFFFFF' : colors.onAccent, fontWeight: '600', fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

export function ConfirmDelete({ what, onConfirm, onCancel }: { what: 'moment' | 'comment'; onConfirm: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Sheet testID="confirm-delete" onClose={onCancel}>
      <Text style={[styles.h, { color: colors.text }]}>{t(`moments.sheets.delete.${what}`)}</Text>
      <Text style={[styles.p, { color: colors.textMuted }]}>{t('moments.sheets.undo')}</Text>
      <Wide label={t('common.delete')} danger onPress={onConfirm} />
      <Wide label={t('common.cancel')} quiet onPress={onCancel} />
    </Sheet>
  );
}

const REASONS = ['spam', 'rude', 'sexual', 'hate', 'other'];

export function ReportSheet({ name, onReport, onCancel, title, note }: { name: string; onReport: (reason: string) => void; onCancel: () => void; title?: string; note?: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [pick, setPick] = useState<string | null>(null);
  return (
    <Sheet testID="report-sheet" onClose={onCancel}>
      <Text style={[styles.h, { color: colors.text }]}>{title ?? t('moments.sheets.reportComment')}</Text>
      <Text style={[styles.p, { color: colors.textMuted }]}>{note ?? t('moments.sheets.reportNote', { name })}</Text>
      {REASONS.map((k) => {
        const label = t(`moments.sheets.reason.${k}`);
        return (
        <Pressable
          key={k}
          accessibilityRole="radio"
          accessibilityLabel={label}
          accessibilityState={{ selected: pick === k }}
          onPress={() => setPick(k)}
          style={[styles.opt, { backgroundColor: colors.fill, borderColor: pick === k ? colors.text : 'transparent' }]}
        >
          <Text style={{ color: colors.text, fontSize: 15 }}>{label}</Text>
          {pick === k ? <Icon name="checkmark" size={18} /> : null}
        </Pressable>
        );
      })}
      <View style={{ opacity: pick ? 1 : 0.4 }}>
        <Wide label={t('moments.sheets.report')} onPress={() => pick && onReport(pick)} />
      </View>
    </Sheet>
  );
}

export function BlockSheet({ name, onBlock, onCancel }: { name: string; onBlock: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Sheet testID="block-sheet" onClose={onCancel}>
      <Text style={[styles.h, { color: colors.text }]}>{t('moments.sheets.blockTitle', { name })}</Text>
      <Text style={[styles.p, { color: colors.textMuted }]}>
        {t('moments.sheets.blockBody', { name })}
      </Text>
      <Wide label={t('moments.sheets.block')} danger onPress={onBlock} />
      <Wide label={t('common.cancel')} quiet onPress={onCancel} />
    </Sheet>
  );
}

export function CommentMenu({
  name, liked, mine, canDelete, onClose, onLike, onReply, onCopy, onTranslate, onReport, onBlock, onDelete,
}: {
  name: string; liked: boolean; mine: boolean; canDelete: boolean;
  onClose: () => void; onLike: () => void; onReply: () => void; onCopy: () => void; onTranslate: () => void;
  onReport: () => void; onBlock: () => void; onDelete: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const row = (icon: IconName, label: string, on: () => void, danger?: boolean) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={on} style={[styles.row, { borderColor: colors.glassBorder }]}>
      <Text style={{ color: danger ? colors.danger : colors.text, fontSize: 16 }}>{label}</Text>
      <Icon name={icon} size={18} color={danger ? colors.danger : colors.text} />
    </Pressable>
  );
  return (
    <Sheet testID="comment-menu" onClose={onClose}>
      {row(liked ? 'heart' : 'heart-outline', liked ? t('moments.card.unlike') : t('moments.card.like'), onLike)}
      {row('arrow-undo-outline', t('moments.sheets.reply'), onReply)}
      {row('copy-outline', t('moments.sheets.copy'), onCopy)}
      {row('language-outline', t('moments.sheets.translate'), onTranslate)}
      {!mine ? row('flag-outline', t('moments.sheets.reportComment'), onReport, true) : null}
      {!mine ? row('ban-outline', t('moments.sheets.blockName', { name }), onBlock, true) : null}
      {canDelete ? row('trash-outline', t('common.delete'), onDelete, true) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 28 },
  grab: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  h: { fontSize: 18, fontWeight: '700', marginBottom: 6 },
  p: { fontSize: 14, lineHeight: 20, marginBottom: 14 },
  btn: { height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  opt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
