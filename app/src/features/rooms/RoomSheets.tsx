import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { initialsOfFace, nameOfFace, RoomMember, SEATS } from '../../api/rooms';
import { useTheme } from '../../theme';
import { Avatar, Icon, IconName } from '../../ui';
import { Sheet } from '../moments/Sheets';
import { flagOf } from '../profile/flag';

export const roleText = (r: RoomMember['role']) => (r === 'HOST' ? 'Host' : r === 'COHOST' ? 'Co-host' : r === 'WATCHER' ? 'Watching' : 'Member');

function Opt({ label, icon, danger, onPress }: { label: string; icon: IconName; danger?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const color = danger ? colors.danger : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.opt, { borderBottomColor: colors.glassBorder }]}>
      <Text style={{ color, fontSize: 14 }}>{label}</Text>
      <Icon name={icon} size={18} color={color} />
    </Pressable>
  );
}

export type PersonAction = 'profile' | 'cohost' | 'uncohost' | 'remove' | 'report' | 'block' | 'mute' | 'mute_lock' | 'unmute';

// Design screen 5. Host and co-host get the manage rows; everyone else gets profile, report and block.
export function PersonSheet({ member, myRole, voice, talking, onPick, onClose }: { member: RoomMember; myRole: RoomMember['role'] | null; voice?: boolean; talking?: boolean; onPick: (a: PersonAction) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const name = nameOfFace(member.user);
  const isHost = myRole === 'HOST';
  const manager = isHost || myRole === 'COHOST';
  const canRemove = manager && member.role !== 'HOST' && !(myRole === 'COHOST' && member.role === 'COHOST');
  const flag = flagOf(member.user.country);
  const seated = member.role !== 'WATCHER';
  const canMute = manager && seated && canRemove;
  const status = talking ? 'Talking now' : roleText(member.role);
  return (
    <Sheet testID="person-sheet" onClose={onClose}>
      <View style={styles.who}>
        <Avatar size={40} initials={initialsOfFace(member.user)} color={member.user.avatar?.color} />
        <View>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{name}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{`${status}${flag ? ` · ${flag}` : ''}`}</Text>
        </View>
      </View>
      <Opt label="View profile" icon="chevron-forward" onPress={() => onPick('profile')} />
      {canMute && !member.muted ? <Opt label={`Mute ${name}`} icon="mic-off-outline" onPress={() => onPick('mute')} /> : null}
      {canMute && !member.muted && voice ? <Opt label={`Mute and lock (${name} can't unmute)`} icon="lock-closed-outline" onPress={() => onPick('mute_lock')} /> : null}
      {canMute && member.muted ? <Opt label={member.muteLocked ? `Unlock and unmute ${name}` : `Unmute ${name}`} icon="mic-outline" onPress={() => onPick('unmute')} /> : null}
      {isHost && member.role === 'MEMBER' ? <Opt label="Make co-host" icon="star-outline" onPress={() => onPick('cohost')} /> : null}
      {isHost && member.role === 'COHOST' ? <Opt label="Remove co-host" icon="star-outline" onPress={() => onPick('uncohost')} /> : null}
      {canRemove ? <Opt label="Remove from room" icon="remove-circle-outline" danger onPress={() => onPick('remove')} /> : null}
      <Opt label="Report" icon="flag-outline" danger onPress={() => onPick('report')} />
      {!manager ? <Opt label="Block" icon="ban-outline" danger onPress={() => onPick('block')} /> : null}
    </Sheet>
  );
}

export function EndRoomSheet({ onEnd, onCancel }: { onEnd: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  return (
    <Sheet testID="end-room-sheet" onClose={onCancel}>
      <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 6 }}>End this room?</Text>
      <Text style={{ color: colors.textMuted, fontSize: 14, marginBottom: 14 }}>Everyone is taken out and the room closes.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="End room for everyone" onPress={onEnd} style={[styles.wide, { backgroundColor: colors.danger }]}>
        <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 16 }}>End room</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} style={styles.wide}>
        <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>Cancel</Text>
      </Pressable>
    </Sheet>
  );
}

interface WaitingProps {
  watchers: RoomMember[];
  seatsFull: boolean;
  autoAccept: boolean;
  isHost: boolean;
  voice?: boolean;
  onBack: () => void;
  onAccept: (m: RoomMember) => void;
  onDecline: (m: RoomMember) => void;
  onAuto: (on: boolean) => void;
}

// Design screen 8: the host's waiting list.
export function WaitingList({ watchers, seatsFull, autoAccept, isHost, voice, onBack, onAccept, onDecline, onAuto }: WaitingProps) {
  const { colors, spacing } = useTheme();
  const ordered = voice ? watchers : [...watchers].sort((a, b) => Number(b.handRaised) - Number(a.handRaised));
  return (
    <View testID="waiting-list" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.head, { paddingHorizontal: spacing.lg }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to room" onPress={onBack} hitSlop={8}>
          <Icon name="chevron-back" size={22} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', marginLeft: 8 }}>Waiting list</Text>
      </View>
      <View style={{ paddingHorizontal: spacing.lg }}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{`WAITING LIST · ${watchers.length}`}</Text>
        {ordered.length === 0 ? <Text style={{ color: colors.textMuted, fontSize: 14, paddingVertical: 12 }}>No one is waiting.</Text> : null}
        {ordered.map((m) => {
          const name = nameOfFace(m.user);
          return (
            <View key={m.user.userId} testID="waiting-row" style={[styles.row, { borderBottomColor: colors.glassBorder }]}>
              <Avatar size={30} initials={initialsOfFace(m.user)} color={m.user.avatar?.color} />
              <Text style={{ color: colors.text, fontSize: 14, marginLeft: 8 }}>{name}</Text>
              {m.handRaised && !voice ? <Text style={{ marginLeft: 6, fontSize: 12 }}>✋</Text> : null}
              <View style={{ flex: 1 }} />
              {m.handRaised || voice ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${name}`} onPress={() => onDecline(m)} style={[styles.chip, { backgroundColor: colors.fill }]}>
                    <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Decline</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Accept ${name}`} onPress={() => onAccept(m)} style={[styles.chip, { backgroundColor: colors.accent }]}>
                    <Text style={{ color: colors.onAccent, fontSize: 12, fontWeight: '600' }}>Accept</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>hand down</Text>
              )}
            </View>
          );
        })}
        {seatsFull ? (
          <>
            <Text style={[styles.label, { color: colors.textMuted }]}>{`ALL ${SEATS} SEATS ARE TAKEN`}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12.5, lineHeight: 19 }}>
              Accept needs a free seat. Remove someone, or wait until someone leaves. When a seat opens, you get "Seat free: accept …?"
            </Text>
          </>
        ) : null}
        {isHost ? (
          <View style={[styles.row, { borderBottomColor: colors.glassBorder, marginTop: 8 }]}>
            <Text style={{ color: colors.text, fontSize: 14 }}>{voice ? 'Let people in without asking' : 'Auto-accept first in line'}</Text>
            <View style={{ flex: 1 }} />
            <Switch accessibilityLabel={voice ? 'Let people in without asking' : 'Auto-accept first in line'} value={autoAccept} onValueChange={onAuto} trackColor={{ true: colors.onlineDot }} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  opt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  who: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 },
  wide: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  head: { flexDirection: 'row', alignItems: 'center', paddingTop: 44, paddingBottom: 8 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, marginTop: 14, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
});
