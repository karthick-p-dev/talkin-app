import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ReactionKind } from '../../api/chats';
import { useTheme } from '../../theme';
import { Icon, IconName } from '../../ui';

export const REACTIONS: { kind: ReactionKind; glyph: string; label: string }[] = [
  { kind: 'heart', glyph: '❤️', label: 'Heart' },
  { kind: 'laugh', glyph: '😂', label: 'Laugh' },
  { kind: 'wow', glyph: '😮', label: 'Wow' },
  { kind: 'sad', glyph: '😢', label: 'Sad' },
  { kind: 'thumbs_up', glyph: '👍', label: 'Thumbs up' },
];

interface MenuProps {
  canReply: boolean;
  canCopy: boolean;
  canEdit: boolean;
  canReact: boolean;
  onReact: (k: ReactionKind) => void;
  onReply: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function MessageMenu(p: MenuProps) {
  const { colors } = useTheme();
  const item = (icon: IconName, label: string, on: () => void, danger = false) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={on} style={styles.item}>
      <Text style={{ color: danger ? colors.danger : colors.text, fontSize: 17, flex: 1 }}>{label}</Text>
      <Icon name={icon} size={20} color={danger ? colors.danger : colors.text} />
    </Pressable>
  );
  return (
    <Pressable accessibilityLabel="Close menu" onPress={p.onClose} style={styles.backdrop}>
      <View testID="message-menu" style={styles.col}>
        {p.canReact ? (
          <View testID="reaction-bar" style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
            {REACTIONS.map((r) => (
              <Pressable key={r.kind} accessibilityRole="button" accessibilityLabel={r.label} onPress={() => p.onReact(r.kind)} style={styles.react}>
                <Text style={{ fontSize: 26, color: colors.text }}>{r.glyph}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
          {p.canReply ? item('arrow-undo-outline', 'Reply', p.onReply) : null}
          {p.canCopy ? item('copy-outline', 'Copy', p.onCopy) : null}
          {p.canEdit ? item('create-outline', 'Edit', p.onEdit) : null}
          {item('trash-outline', 'Delete', p.onDelete, true)}
        </View>
      </View>
    </Pressable>
  );
}

export function DeleteSheet({ canDeleteForEveryone, onEveryone, onMe, onClose }: { canDeleteForEveryone: boolean; onEveryone: () => void; onMe: () => void; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityLabel="Close delete sheet" onPress={onClose} style={[styles.backdrop, { justifyContent: 'flex-end' }]}>
      <View testID="delete-sheet" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.glassBorder }]}>
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 8 }}>Delete message?</Text>
        {canDeleteForEveryone ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Delete for everyone" onPress={onEveryone} style={styles.item}>
            <Text style={{ color: colors.danger, fontSize: 17, flex: 1 }}>Delete for everyone</Text>
            <Icon name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Delete for me" onPress={onMe} style={styles.item}>
          <Text style={{ color: colors.danger, fontSize: 17, flex: 1 }}>Delete for me</Text>
          <Icon name="eye-off-outline" size={20} color={colors.danger} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onClose} style={styles.item}>
          <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>Cancel</Text>
          <Icon name="close" size={20} />
        </Pressable>
      </View>
    </Pressable>
  );
}


const styles = StyleSheet.create({
  // Above the composer and reply bar, which are drawn after the list.
  backdrop: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)', zIndex: 20, elevation: 20 },
  col: { alignItems: 'center', gap: 10 },
  bar: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, gap: 4 },
  react: { padding: 6 },
  list: { width: 240, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13 },
  sheet: { alignSelf: 'stretch', margin: 12, marginBottom: 24, borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
});
