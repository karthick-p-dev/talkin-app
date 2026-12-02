import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { useTheme } from '../../theme';
import { Avatar, Chip, GlassCard, Icon } from '../../ui';
import { getMe, MyProfile, profileProgress } from './meApi';

interface Props {
  api: ApiClient;
  onOpenSettings: () => void;
}

export function MeScreen({ api, onOpenSettings }: Props) {
  const { colors, spacing } = useTheme();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getMe(api).then(setMe, () => setFailed(true));
  }, [api]);

  const progress = me ? profileProgress(me) : 0;
  const name = me?.displayName || me?.username || '';

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ paddingBottom: 100 }}>
      <View style={[styles.row, { margin: spacing.md }]}>
        <Text style={[styles.title, { color: colors.text }]}>Me</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onOpenSettings}>
          <Icon name="settings-outline" />
        </Pressable>
      </View>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>Could not load your profile.</Text> : null}
      {me ? (
        <GlassCard style={{ margin: spacing.md }}>
          <View style={styles.row}>
            <Avatar initials={me.avatar?.initials ?? name.slice(0, 2).toUpperCase()} color={me.avatar?.color} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 17 }}>{name}</Text>
              {me.country ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{me.country}</Text> : null}
            </View>
          </View>
          {me.intro ? <Text style={{ color: colors.text, marginVertical: spacing.sm }}>{me.intro}</Text> : null}
          <View style={[styles.counts, { marginVertical: spacing.sm }]}>
            <Count label="Followers" value={me.followersCount ?? 0} />
            <Count label="Following" value={me.followingCount ?? 0} />
          </View>
          <View style={styles.chips}>
            {me.nativeLang ? <Chip kind="speak" label={me.nativeLang} /> : null}
            {me.learningLangs?.map((l) => <Chip key={l} kind="learning" label={l} />)}
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: spacing.md }}>Profile {progress}% complete</Text>
          <View style={[styles.track, { backgroundColor: colors.fill }]}>
            <View
              testID="progress-fill"
              accessibilityValue={{ min: 0, max: 100, now: progress }}
              style={{ width: `${progress}%`, height: 6, borderRadius: 3, backgroundColor: colors.accent }}
            />
          </View>
        </GlassCard>
      ) : null}
    </ScrollView>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 17 }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counts: { flexDirection: 'row', gap: 32 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  track: { height: 6, borderRadius: 3, marginTop: 4, overflow: 'hidden' },
});
