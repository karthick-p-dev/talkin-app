import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Icon, SearchField } from '../../ui';

export interface PickItem {
  key: string;
  label: string;
  prefix?: string;
}

interface Props {
  title: string;
  items: PickItem[];
  selected?: string;
  searchable?: boolean;
  onPick: (key: string) => void;
  onClose: () => void;
}

export function PickerSheet({ title, items, selected, searchable, onPick, onClose }: Props) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const shown = term ? items.filter((i) => i.label.toLowerCase().includes(term)) : items;
  return (
    <View testID="picker-sheet" style={{ flex: 1, backgroundColor: colors.surface, paddingTop: spacing.xl + spacing.lg }}>
      <View style={[styles.bar, { paddingHorizontal: spacing.lg }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('profile.closePicker')} onPress={onClose} style={styles.side}>
          <Icon name="chevron-back" size={20} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>
        <View style={styles.side} />
      </View>
      {searchable ? (
        <View style={{ padding: spacing.lg }}>
          <SearchField label={t('profile.searchTitle', { title })} placeholder={t('common.search')} value={q} onChangeText={setQ} autoCapitalize="none" />
        </View>
      ) : null}
      <FlatList
        data={shown}
        keyExtractor={(i) => i.key}
        initialNumToRender={items.length > 120 ? 30 : items.length}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={{ color: colors.textMuted, margin: spacing.lg }}>{t('profile.nothingFound')}</Text>}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: item.key === selected }}
            onPress={() => onPick(item.key)}
            style={[styles.row, { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomColor: colors.glassBorder }]}
          >
            {item.prefix ? <Text style={{ fontSize: 22 }}>{item.prefix}</Text> : null}
            <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{item.label}</Text>
            {item.key === selected ? <Icon name="checkmark" size={18} /> : null}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 32, height: 32, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
