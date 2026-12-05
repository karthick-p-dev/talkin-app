import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { errorText } from '../../api/rooms';
import { createMoment, MAX_PHOTOS, Moment, MOMENT_MAX } from '../../api/moments';
import { formatNumber, useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { toJpeg, uploadPhoto } from './photos';

interface Props {
  api: ApiClient;
  onClose: () => void;
  onPosted: (m: Moment) => void;
}

interface Pick {
  key: number;
  uri: string;
  state: 'uploading' | 'done' | 'failed';
  progress: number;
  mediaId?: string;
}

export function NewMomentScreen({ api, onClose, onPosted }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [text, setText] = useState('');
  const [picks, setPicks] = useState<Pick[]>([]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = useRef(1);

  const patch = (key: number, p: Partial<Pick>) => setPicks((cur) => cur.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function send(key: number, uri: string) {
    patch(key, { state: 'uploading', progress: 0 });
    try {
      const up = await uploadPhoto(api, uri, (f) => patch(key, { progress: f }));
      patch(key, { state: 'done', progress: 1, mediaId: up.id });
    } catch {
      patch(key, { state: 'failed' });
    }
  }

  async function add() {
    setError(null);
    const room = MAX_PHOTOS - picks.length;
    if (room <= 0) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(t('moments.new.permission'));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.85 });
    if (res.canceled) return;
    for (const asset of res.assets.slice(0, room)) {
      const key = next.current++;
      setPicks((cur) => [...cur, { key, uri: asset.uri, state: 'uploading', progress: 0 }]);
      try {
        const jpeg = await toJpeg(asset.uri, asset.width);
        patch(key, { uri: jpeg.uri });
        send(key, jpeg.uri);
      } catch {
        patch(key, { state: 'failed' });
      }
    }
  }

  const ready = (text.trim().length > 0 || picks.length > 0) && picks.every((p) => p.state === 'done') && !posting;

  async function post() {
    if (!ready) return;
    setPosting(true);
    setError(null);
    try {
      const m = await createMoment(api, text.trim(), picks.map((p) => p.mediaId as string));
      onPosted(m);
    } catch (e) {
      setPosting(false);
      setError(errorText(e, t('moments.new.postFailed')));
    }
  }

  return (
    <View testID="new-moment" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={[styles.top, { padding: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={[styles.round, { backgroundColor: colors.chipBg }]}>
          <Icon name="close" size={18} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{t('moments.new.title')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.new.post')} accessibilityState={{ disabled: !ready }} disabled={!ready} onPress={post} style={[styles.post, { backgroundColor: colors.accent, opacity: ready ? 1 : 0.35 }]}>
          <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 13 }}>{posting ? t('moments.new.posting') : t('moments.new.post')}</Text>
        </Pressable>
      </View>
      <TextInput
        accessibilityLabel={t('moments.new.textLabel')}
        multiline
        maxLength={MOMENT_MAX}
        value={text}
        onChangeText={setText}
        placeholder={t('moments.new.placeholder')}
        placeholderTextColor={colors.textMuted}
        style={[styles.field, { color: colors.text, marginHorizontal: spacing.md }]}
      />
      {picks.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.md, paddingVertical: 8 }} style={{ flexGrow: 0 }}>
          {picks.map((p) => (
            <View key={p.key} testID="pick" style={[styles.thumb, { backgroundColor: colors.fill }]}>
              <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              {p.state === 'uploading' ? (
                <View style={styles.shade}>
                  <Text testID="pick-progress" style={styles.shadeText}>{formatNumber(p.progress, { style: 'percent', maximumFractionDigits: 0 })}</Text>
                </View>
              ) : null}
              {p.state === 'failed' ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('moments.new.retryUpload')} onPress={() => send(p.key, p.uri)} style={styles.shade}>
                  <Icon name="refresh" size={22} color="#FFFFFF" />
                  <Text style={styles.shadeText}>{t('moments.new.retry')}</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel={t('moments.new.removePhoto')} onPress={() => setPicks((cur) => cur.filter((x) => x.key !== p.key))} style={styles.x}>
                <Icon name="close" size={14} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {error ? <Text style={{ color: colors.danger, marginHorizontal: spacing.md, marginBottom: 6 }}>{error}</Text> : null}
      <View style={[styles.tools, { borderColor: colors.glassBorder, paddingHorizontal: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.new.addPhotos')} disabled={picks.length >= MAX_PHOTOS} onPress={add} style={[styles.tool, { backgroundColor: colors.chipBg, opacity: picks.length >= MAX_PHOTOS ? 0.4 : 1 }]}>
          <Icon name="image-outline" size={20} />
        </Pressable>
        <Text testID="char-count" style={{ color: colors.textMuted, fontSize: 12, marginLeft: 'auto' }}>{t('moments.new.charCount', { used: text.length, max: MOMENT_MAX })}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  post: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  field: { minHeight: 130, fontSize: 16, textAlignVertical: 'top', paddingVertical: 6 },
  thumb: { width: 76, height: 76, borderRadius: 12, overflow: 'hidden' },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  shadeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  x: { position: 'absolute', top: 3, right: 3, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  tool: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
