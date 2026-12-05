import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { listLikers, listVisited, listVisitors, TimedUser } from '../../api/people';
import { usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Avatar, GenderAgeBadge, Icon } from '../../ui';
import { flagOf } from '../profile/flag';
import { t, useT } from '../../i18n';

export type VisitTab = 'Visitors' | 'Visited';

export function timeAgo(iso?: string | null, now = Date.now()): string {
  const at = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(at)) return '';
  const s = Math.max(0, Math.floor((now - at) / 1000));
  if (s < 60) return t('people.justNow');
  if (s < 3600) return t('people.minutesAgo', { n: Math.floor(s / 60) });
  if (s < 86400) return t('people.hoursAgo', { n: Math.floor(s / 3600) });
  return t('people.daysAgo', { n: Math.floor(s / 86400) });
}

interface Props {
  api: ApiClient;
  kind: 'likes' | 'visits';
  onClose: () => void;
  onOpenProfile: (id: number) => void;
}

export function ActivitySheet({ api, kind, onClose, onOpenProfile }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [tab, setTab] = useState<VisitTab>('Visitors');
  const [rows, setRows] = useState<TimedUser[] | null>(null);
  const [failed, setFailed] = useState(false);

  const isOnline = usePresence(api, (rows ?? []).map((u) => u.id));

  useEffect(() => {
    let live = true;
    setRows(null);
    setFailed(false);
    const load = kind === 'likes' ? listLikers : tab === 'Visitors' ? listVisitors : listVisited;
    load(api).then(
      (l) => live && setRows(l),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, kind, tab]);

  return (
    <View testID="activity-sheet" style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface, paddingTop: spacing.xl }]}>
      <View style={[styles.top, { paddingHorizontal: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('people.closeList')} onPress={onClose} hitSlop={8}>
          <Icon name="chevron-back" size={24} />
        </Pressable>
        {kind === 'likes' ? (
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{t('people.likedYou')}</Text>
        ) : (
          <View style={[styles.seg, { backgroundColor: colors.chipBg }]}>
            {(['Visitors', 'Visited'] as VisitTab[]).map((v) => (
              <Pressable
                key={v}
                accessibilityRole="tab"
                accessibilityLabel={t('people.tab', { name: t(`people.${v === 'Visitors' ? 'visitors' : 'visited'}`) })}
                accessibilityState={{ selected: tab === v }}
                onPress={() => setTab(v)}
                style={[styles.segItem, tab === v && { backgroundColor: colors.surface }]}
              >
                <Text style={{ color: tab === v ? colors.text : colors.textMuted, fontSize: 13, fontWeight: '600' }}>{t(`people.${v === 'Visitors' ? 'visitors' : 'visited'}`)}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={{ width: 24 }} />
      </View>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>{t('people.listFailed')}</Text> : null}
      {rows && rows.length === 0 ? <Text style={{ color: colors.textMuted, margin: spacing.md }}>{t('people.listEmpty')}</Text> : null}
      <FlatList
        data={rows ?? []}
        keyExtractor={(u) => String(u.id)}
        renderItem={({ item }) => {
          const name = item.displayName || item.username;
          const flag = flagOf(item.country);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('people.openProfile', { name })}
              testID="user-row"
              onPress={() => onOpenProfile(item.id)}
              style={[styles.row, { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }]}
            >
              <Avatar initials={item.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={item.avatar?.color} online={isOnline(item.id)} />
              <View style={{ marginLeft: spacing.md, flex: 1 }}>
                <View style={styles.nameLine}>
                  <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{flag ? `${name} ${flag}` : name}</Text>
                  <GenderAgeBadge gender={item.gender} age={item.age} />
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>@{item.username}</Text>
              </View>
              {kind === 'visits' ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{timeAgo(item.at)}</Text> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  seg: { flexDirection: 'row', borderRadius: 9, padding: 2 },
  segItem: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 7 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
