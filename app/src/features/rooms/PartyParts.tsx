import { useEffect, useState } from 'react';
import { TranslatableText } from '../chat/translate/TranslatableText';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { followUser, getUser, OtherProfile, unfollowUser } from '../../api/people';
import { initialsOfFace, nameOfFace, RoomMember } from '../../api/rooms';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Avatar, Chip, GenderAgeBadge, Icon } from '../../ui';
import { flagLabel } from '../../ui/Flag';
import { languageName } from '../../i18n/region';
import { LANGUAGES } from '../profile/languages';
import { Sheet } from '../moments/Sheets';

export type PersonAction = 'cohost' | 'uncohost' | 'remove' | 'report' | 'block' | 'mute' | 'mute_lock' | 'unmute' | 'accept' | 'decline';

const firstName = (m: RoomMember) => nameOfFace(m.user).trim().split(/\s+/)[0];

const RULE_KEYS = ['intro', 'r1', 'r2', 'r3', 'r4', 'r5', 'outro'];

export function PartyRulesSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const rules = RULE_KEYS.map((k) => t(`rooms.rules.${k}`));
  return (
    <Sheet testID="party-rules-sheet" onClose={onClose}>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 8 }}>{t('rooms.rules.title')}</Text>
      {rules.map((text, i) => (
        <Text key={i} style={{ color: i === 0 || i === rules.length - 1 ? colors.text : colors.textMuted, fontSize: 14, lineHeight: 21, marginBottom: 4, fontWeight: i === 0 ? '700' : '400' }}>
          {text}
        </Text>
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.rules.gotIt')} onPress={onClose} style={[styles.wide, { backgroundColor: colors.accent }]}>
        <Text style={{ color: colors.onAccent, fontWeight: '600', fontSize: 16 }}>{t('rooms.rules.gotIt')}</Text>
      </Pressable>
    </Sheet>
  );
}

export function RulesCard({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="rules-card" style={[styles.card, { backgroundColor: colors.fill, borderColor: colors.glassBorder }]}>
      <Text style={{ color: colors.textMuted, fontSize: 12, flex: 1 }}>{t('rooms.rules.card')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.rules.title')} onPress={onOpen} hitSlop={6}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{t('rooms.rules.title')}</Text>
      </Pressable>
    </View>
  );
}

interface RowProps {
  watchers: RoomMember[];
  canManage: boolean;
  isHost: boolean;
  voice: boolean;
  autoAccept: boolean;
  onOpen: (m: RoomMember) => void;
  onAccept: (m: RoomMember) => void;
  onAuto: (on: boolean) => void;
}

// Everyone sees the waiting faces. The host and co-hosts get a one-tap Accept under a raised hand.
export function WaitingRow({ watchers, canManage, isHost, voice, autoAccept, onOpen, onAccept, onAuto }: RowProps) {
  const t = useT();
  const { colors } = useTheme();
  if (watchers.length === 0) return null;
  return (
    <View testID="waiting-row-wrap" style={[styles.waitWrap, { borderBottomColor: colors.glassBorder }]}>
      <View style={styles.waitHead}>
        <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 }}>{t('rooms.waiting.head', { n: watchers.length })}</Text>
        <View style={{ flex: 1 }} />
        {isHost ? (
          <>
            <Text style={{ color: colors.textMuted, fontSize: 11, marginRight: 6 }}>{t('rooms.autoAccept')}</Text>
            <Switch accessibilityLabel={t('rooms.autoAccept')} value={autoAccept} onValueChange={onAuto} trackColor={{ true: colors.onlineDot }} style={{ transform: [{ scale: 0.75 }] }} />
          </>
        ) : null}
      </View>
      <ScrollView testID="waiting-row" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 14 }}>
        {watchers.map((m) => (
          <View key={m.user.userId} style={styles.face}>
            <Pressable testID="waiting-face" accessibilityRole="button" accessibilityLabel={t('rooms.waiting.face', { name: nameOfFace(m.user) })} onPress={() => onOpen(m)} style={{ alignItems: 'center', gap: 2 }}>
              <View>
                <Avatar size={40} initials={initialsOfFace(m.user)} color={m.user.avatar?.color} />
                {m.handRaised ? <Text testID="hand-up" style={styles.hand}>✋</Text> : null}
              </View>
              <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 10, maxWidth: 56 }}>{firstName(m)}</Text>
            </Pressable>
            {canManage && (m.handRaised || voice) ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.waiting.accept', { name: nameOfFace(m.user) })} onPress={() => onAccept(m)} style={[styles.accept, { backgroundColor: colors.accent }]}>
                <Text style={{ color: colors.onAccent, fontSize: 11, fontWeight: '700' }}>{t('rooms.action.accept')}</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const EMOJI: Record<string, string> = {
  Music: '🎵', Movies: '🎬', Travel: '✈️', Food: '🍜', Sports: '⚽', Books: '📚', Tech: '💻', Art: '🎨', Gaming: '🎮',
};
const langName = (code: string) => languageName(code, LANGUAGES.find((l) => l.code === code)?.name ?? code);

function interestLabel(name: string, t: (k: string, o?: Record<string, unknown>) => string) {
  return t(`rooms.interests.${name}`, { defaultValue: name });
}

function Act({ label, danger, primary, onPress }: { label: string; danger?: boolean; primary?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.act, { backgroundColor: primary ? colors.accent : danger ? 'rgba(255,59,48,0.12)' : colors.fill }]}
    >
      <Text style={{ color: primary ? colors.onAccent : danger ? colors.danger : colors.text, fontSize: 12.5, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

interface DrawerProps {
  api: ApiClient;
  member: RoomMember;
  myId: number | null;
  myRole: RoomMember['role'] | null;
  voice: boolean;
  onPick: (a: PersonAction) => void;
  onClose: () => void;
}

// A bottom drawer (85% high) with the person's profile. The party and its voice keep running underneath.
export function ProfileDrawer({ api, member, myId, myRole, voice, onPick, onClose }: DrawerProps) {
  const t = useT();
  const { colors, spacing } = useTheme();
  const [p, setP] = useState<OtherProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const id = member.user.userId;
  const self = id === myId;
  const name = nameOfFace(member.user);
  const isHost = myRole === 'HOST';
  const manager = isHost || myRole === 'COHOST';
  const waiting = member.role === 'WATCHER';
  const canRemove = manager && !self && member.role !== 'HOST' && !(myRole === 'COHOST' && member.role === 'COHOST');
  const canMute = canRemove && !waiting;

  useEffect(() => {
    let live = true;
    getUser(api, id).then(
      (u) => live && setP(u),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, id]);

  async function toggleFollow() {
    if (!p) return;
    const was = !!p.isFollowing;
    try {
      await (was ? unfollowUser : followUser)(api, id);
      setP({ ...p, isFollowing: !was });
    } catch {
      setFailed(true);
    }
  }

  const face = member.user;
  const place = flagLabel(p?.country ?? face.country);
  const interests = p?.interests ?? [];
  const learning = p?.learningLangs ?? [];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable testID="profile-drawer-dim" accessibilityLabel={t('rooms.close')} style={styles.dim} onPress={onClose}>
        <Pressable accessible={false} testID="profile-drawer" style={[styles.drawer, { backgroundColor: colors.surface }]}>
          <View style={[styles.grab, { backgroundColor: colors.glassBorder }]} />
          <View style={styles.top}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ flex: 1 }} testID="drawer-actions">
              {manager && waiting && !self ? <Act primary label={t('rooms.action.accept')} onPress={() => onPick('accept')} /> : null}
              {manager && waiting && !self ? <Act label={t('rooms.action.decline')} onPress={() => onPick('decline')} /> : null}
              {canMute && !member.muted ? <Act label={t('rooms.action.mute')} onPress={() => onPick('mute')} /> : null}
              {canMute && !member.muted && voice ? <Act label={t('rooms.action.muteLock')} onPress={() => onPick('mute_lock')} /> : null}
              {canMute && member.muted ? <Act label={member.muteLocked ? t('rooms.action.unlockUnmute') : t('rooms.action.unmute')} onPress={() => onPick('unmute')} /> : null}
              {isHost && member.role === 'MEMBER' ? <Act label={t('rooms.action.cohost')} onPress={() => onPick('cohost')} /> : null}
              {isHost && member.role === 'COHOST' ? <Act label={t('rooms.action.uncohost')} onPress={() => onPick('uncohost')} /> : null}
              {canRemove ? <Act danger label={t('rooms.action.remove')} onPress={() => onPick('remove')} /> : null}
              {!self ? <Act danger label={t('rooms.action.report')} onPress={() => onPick('report')} /> : null}
              {!self && !manager ? <Act danger label={t('rooms.action.block')} onPress={() => onPick('block')} /> : null}
            </ScrollView>
            <Pressable accessibilityRole="button" accessibilityLabel={t('rooms.closeProfile')} onPress={onClose} hitSlop={8} style={[styles.x, { backgroundColor: colors.fill }]}>
              <Icon name="close" size={16} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: 14 }}>
            <View style={{ alignItems: 'center', gap: 3, marginTop: 6 }}>
              <Avatar size={84} initials={initialsOfFace(face)} color={face.avatar?.color} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{name}</Text>
                <GenderAgeBadge gender={p?.gender ?? face.gender} age={p?.age ?? face.age} />
              </View>
              {place ? <Text testID="drawer-place" style={{ color: colors.textMuted, fontSize: 13 }}>{place}</Text> : null}
              {!self ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={p?.isFollowing ? t('rooms.follow.following') : t('rooms.follow.follow')}
                  onPress={toggleFollow}
                  disabled={!p}
                  style={[styles.follow, { backgroundColor: p?.isFollowing ? colors.fill : colors.accent, opacity: p ? 1 : 0.4 }]}
                >
                  <Text style={{ color: p?.isFollowing ? colors.text : colors.onAccent, fontWeight: '700', fontSize: 14 }}>{p?.isFollowing ? t('rooms.follow.following') : t('rooms.follow.follow')}</Text>
                </Pressable>
              ) : null}
            </View>
            {failed && !p ? <Text style={{ color: colors.danger, textAlign: 'center' }}>{t('rooms.profile.loadFailed')}</Text> : null}
            <View style={styles.counts}>
              <View style={{ alignItems: 'center' }}>
                <Text testID="drawer-moments" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p?.momentCount ?? 0}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>{t('rooms.profile.moments')}</Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <Text testID="drawer-reviews" style={{ color: colors.text, fontWeight: '700', fontSize: 20 }}>{p?.reviewCount ?? 0}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>{t('rooms.profile.reviews')}</Text>
              </View>
            </View>
            {p?.intro ? (
              <View style={[styles.box, { backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{t('rooms.profile.about')}</Text>
                <TranslatableText api={api} text={p.intro} kind="About" mine={self} theirLang={p.nativeLang} style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} />
              </View>
            ) : null}
            {p?.nativeLang || learning.length ? (
              <View style={[styles.box, { backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{t('rooms.profile.languages')}</Text>
                <View style={styles.chips}>
                  {p?.nativeLang ? <Chip kind="speak" label={langName(p.nativeLang)} /> : null}
                  {learning.map((l) => (
                    <Chip key={l} kind="learning" label={langName(l)} />
                  ))}
                </View>
              </View>
            ) : null}
            {interests.length ? (
              <View style={[styles.box, { backgroundColor: colors.fill }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{t('rooms.profile.interests')}</Text>
                <View style={styles.chips}>
                  {interests.map((i) => (
                    <Chip key={i} kind="tag" label={`${EMOJI[i] ?? '✨'} ${interestLabel(i, t)}`} />
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wide: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginTop: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  waitWrap: { paddingTop: 8, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  waitHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginBottom: 6 },
  face: { alignItems: 'center', gap: 4 },
  hand: { position: 'absolute', right: -6, top: -4, fontSize: 13 },
  accept: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'flex-end' },
  drawer: { height: '85%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
  grab: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, marginBottom: 6 },
  act: { paddingHorizontal: 12, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  x: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  follow: { paddingHorizontal: 22, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  counts: { flexDirection: 'row', justifyContent: 'space-around' },
  box: { borderRadius: 18, padding: 14, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
