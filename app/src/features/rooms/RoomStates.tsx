import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { initialsOfFace, nameOfFace, RoomItem, SEATS, tryJoin } from '../../api/rooms';
import { useTheme } from '../../theme';
import { Avatar, Icon, IconName } from '../../ui';
import { joinKind, policyText } from './roomText';

// Screens 11 (removed) and the ended state: a centred message and one button.
export function RoomEndState({ kind, topic, onBack }: { kind: 'removed' | 'ended' | 'time_up'; topic?: string; onBack: () => void }) {
  const { colors, spacing } = useTheme();
  const removed = kind === 'removed';
  const icon: IconName = removed ? 'ban-outline' : 'checkmark-circle-outline';
  return (
    <View testID={removed ? 'room-removed' : 'room-ended'} style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={[styles.top, { padding: spacing.lg }]}>
        <Text style={{ color: colors.text, fontSize: 14 }}>Party</Text>
      </View>
      <View style={styles.mid}>
        <View style={[styles.circle, { backgroundColor: removed ? 'rgba(255,59,48,0.12)' : colors.fill }]}>
          <Icon name={icon} size={30} color={removed ? colors.danger : colors.text} />
        </View>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{removed ? 'You were removed from the party' : kind === 'time_up' ? 'This party ended: the 1-hour limit was reached' : 'This party ended'}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
          {removed
            ? `The host removed you from ${topic ? `"${topic}"` : 'this party'}. You can't join this party again.`
            : kind === 'time_up'
              ? `${topic ? `"${topic}"` : 'The party'} ran for its full hour. Start a new party any time.`
              : `${topic ? `"${topic}" is` : 'The party is'} over. Everyone has left or the host ended it.`}
        </Text>
        {removed ? (
          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 10 }}>
            Can't join other parties where someone you blocked is in the party.
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to Party"
        onPress={onBack}
        style={[styles.cta, { backgroundColor: colors.fill, marginHorizontal: spacing.lg, marginBottom: spacing.xl + 8 }]}
      >
        <Text style={{ color: colors.text, fontWeight: '700' }}>Back to Party</Text>
      </Pressable>
    </View>
  );
}

// Screen 15: before you join. Voice parties add the network address note and say you join as a listener.
export function RoomPreview({ api, room, onBack, onJoined }: { api: ApiClient; room: RoomItem; onBack: () => void; onJoined: (id: number) => void }) {
  const { colors, spacing } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kind = joinKind(room);
  useEffect(() => setError(null), [room.id]);

  async function join() {
    setBusy(true);
    setError(null);
    const res = await tryJoin(api, room.id);
    setBusy(false);
    if (res.ok || res.code === 'REMOVED') onJoined(room.id);
    else setError(res.text);
  }

  return (
    <View testID="room-preview" style={[styles.screen, { backgroundColor: colors.surface }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Party" onPress={onBack} style={[styles.top, { padding: spacing.lg, gap: 4 }]} hitSlop={8}>
        <Icon name="chevron-back" size={18} />
        <Text style={{ color: colors.text, fontSize: 14 }}>Party</Text>
      </Pressable>
      <View style={styles.mid}>
        <Avatar size={64} initials={initialsOfFace(room.host)} color={room.host.avatar?.color} />
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' }}>{room.topic}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
          {room.voice
            ? `Voice party · ${policyText(room.joinPolicy, room.host)}\nhosted by ${nameOfFace(room.host)} · ${room.seatCount}/${SEATS} · ${room.seatCount} can talk`
            : `Chat party · hosted by ${nameOfFace(room.host)}\n${policyText(room.joinPolicy, room.host)} · ${room.seatCount}/${SEATS}`}
        </Text>
        {room.voice ? (
          <>
            <View testID="network-note" style={[styles.note, { backgroundColor: colors.fill, flexDirection: 'row', gap: 8 }]}>
              <Icon name="lock-closed-outline" size={14} color={colors.textMuted} />
              <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, flex: 1 }}>Others in the party can see your network address in a voice party.</Text>
            </View>
            <Text testID="listener-note" style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center' }}>You join as a listener. Raise a hand to talk.</Text>
          </>
        ) : (
          <View style={[styles.note, { backgroundColor: colors.fill }]}>
            <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>
              {kind === 'join' ? 'Everyone in the party can type. You can leave any time.' : 'The party is full. You can watch the chat and raise a hand to get a seat.'}
            </Text>
          </View>
        )}
        {error ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 13, textAlign: 'center' }}>{error}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={kind === 'watch' ? 'Watch party' : 'Join party'}
        accessibilityState={{ disabled: kind === 'full' || busy }}
        disabled={kind === 'full' || busy}
        onPress={join}
        style={[styles.cta, { backgroundColor: colors.accent, marginHorizontal: spacing.lg, marginBottom: spacing.xl + 8, opacity: kind === 'full' || busy ? 0.5 : 1 }]}
      >
        <Text style={{ color: colors.onAccent, fontWeight: '700' }}>{kind === 'watch' ? 'Watch party' : kind === 'full' ? 'Party full' : 'Join party'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', paddingTop: 40 },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 10 },
  circle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  cta: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
