import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { useT } from '../../i18n';

export type ProfileTab = 'Moments' | 'Reviews';

interface Props {
  tab: ProfileTab;
  onTab: (t: ProfileTab) => void;
  moments?: number;
  reviews?: number;
}

// Moments | Reviews, swapped in place like Followers | Following.
export function ProfileTabs({ tab, onTab, moments, reviews }: Props) {
  const { colors } = useTheme();
  const tr = useT();
  const count = { Moments: moments, Reviews: reviews };
  return (
    <View testID="profile-tabs" style={[styles.seg, { backgroundColor: colors.chipBg }]}>
      {(['Moments', 'Reviews'] as ProfileTab[]).map((t) => (
        <Pressable
          key={t}
          accessibilityRole="tab"
          accessibilityLabel={tr('people.tab', { name: tr(`people.${t === 'Moments' ? 'moments' : 'reviews'}`) })}
          accessibilityState={{ selected: tab === t }}
          onPress={() => onTab(t)}
          style={[styles.item, tab === t && { backgroundColor: colors.surface }]}
        >
          <Text style={{ color: tab === t ? colors.text : colors.textMuted, fontSize: 14, fontWeight: '600' }}>
            {tr(`people.${t === 'Moments' ? 'moments' : 'reviews'}`)}
            {count[t] != null ? ` ${count[t]}` : ''}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  item: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
});
