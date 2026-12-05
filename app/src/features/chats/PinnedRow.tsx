import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PinnedPerson } from '../../api/pins';
import { useTheme } from '../../theme';
import { Avatar } from '../../ui';
import { useT } from '../../i18n';

const initialsOf = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

export function PinnedRow({ pins, isOnline, onOpen, onLongPress }: { pins: PinnedPerson[]; isOnline: (id: number) => boolean; onOpen: (p: PinnedPerson) => void; onLongPress: (p: PinnedPerson) => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  if (pins.length === 0) return null;
  return (
    <View testID="pinned-row">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md, paddingVertical: spacing.sm }}>
        {pins.map((p) => {
          const name = p.displayName || t('common.unknown');
          return (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={t('chats.pinned', { name })} onPress={() => onOpen(p)} onLongPress={() => onLongPress(p)} style={styles.item} testID="pinned-item">
              <View>
                <Avatar size={56} initials={p.avatar?.initials ?? initialsOf(name)} color={p.avatar?.color} online={isOnline(p.id)} />
                {p.unreadCount > 0 ? <View testID="pinned-unread" style={[styles.unread, { backgroundColor: colors.accent, borderColor: colors.surface }]} /> : null}
              </View>
              <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12, marginTop: 4, maxWidth: 64 }}>{name.split(' ')[0]}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { alignItems: 'center' },
  unread: { position: 'absolute', top: 0, right: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
});
