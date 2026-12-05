import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { listReviews, putReview, Review } from '../../api/people';
import { useTheme } from '../../theme';
import { Button, Icon, TextField } from '../../ui';
import { ActivitySheet } from './ActivitySheet';
import { usePresence } from '../../realtime/presence';
import { ReviewRow } from './ReviewsSection';
import { ListTab, UserListSheet } from './UserListSheet';
import { useT } from '../../i18n';
import { errorText } from '../../api/rooms';

export type SheetState = { kind: 'list'; tab: ListTab } | { kind: 'reviews' } | { kind: 'write' } | { kind: 'likes' } | { kind: 'visits' } | null;

export const REVIEW_MAX = 300;

interface Props {
  api: ApiClient;
  userId: number;
  sheet: SheetState;
  mine: Review | null;
  onClose: () => void;
  onOpenProfile: (id: number) => void;
  onReviewSaved: () => void;
}

export function ProfileSheets({ api, userId, sheet, mine, onClose, onOpenProfile, onReviewSaved }: Props) {
  if (!sheet) return null;
  if (sheet.kind === 'list') {
    return <UserListSheet api={api} userId={userId} initialTab={sheet.tab} onClose={onClose} onOpenProfile={onOpenProfile} />;
  }
  if (sheet.kind === 'likes' || sheet.kind === 'visits') {
    return <ActivitySheet api={api} kind={sheet.kind} onClose={onClose} onOpenProfile={onOpenProfile} />;
  }
  if (sheet.kind === 'reviews') {
    return <AllReviewsSheet api={api} userId={userId} onClose={onClose} onOpenProfile={onOpenProfile} />;
  }
  return <WriteReviewSheet api={api} userId={userId} mine={mine} onClose={onClose} onSaved={onReviewSaved} />;
}

export function SheetFrame({ title, onClose, children, testID }: { title: string; onClose: () => void; children: React.ReactNode; testID: string }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  return (
    <View testID={testID} style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface, paddingTop: spacing.xl }]}>
      <View style={[styles.top, { paddingHorizontal: spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('people.closeSheet')} onPress={onClose} hitSlop={8}>
          <Icon name="chevron-back" size={24} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>
        <View style={{ width: 24 }} />
      </View>
      {children}
    </View>
  );
}

function AllReviewsSheet({ api, userId, onClose, onOpenProfile }: { api: ApiClient; userId: number; onClose: () => void; onOpenProfile: (id: number) => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [rows, setRows] = useState<Review[] | null>(null);
  const [failed, setFailed] = useState(false);
  const isOnline = usePresence(api, (rows ?? []).map((r) => r.reviewerId));
  useEffect(() => {
    let live = true;
    listReviews(api, userId, 0, 100).then(
      (l) => live && setRows(l),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, userId]);
  return (
    <SheetFrame testID="all-reviews-sheet" title={t('people.reviews')} onClose={onClose}>
      {failed ? <Text style={{ color: colors.danger, margin: spacing.md }}>{t('people.reviewsFailed')}</Text> : null}
      <FlatList
        data={rows ?? []}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ paddingHorizontal: spacing.lg }}
        renderItem={({ item }) => <ReviewRow review={item} online={isOnline(item.reviewerId)} onOpenProfile={onOpenProfile} />}
      />
    </SheetFrame>
  );
}

function WriteReviewSheet({ api, userId, mine, onClose, onSaved }: { api: ApiClient; userId: number; mine: Review | null; onClose: () => void; onSaved: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [text, setText] = useState(mine?.text ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await putReview(api, userId, text.trim());
      onSaved();
      onClose();
    } catch (e) {
      setError(errorText(e, t('people.reviewSaveFailed')));
      setBusy(false);
    }
  }

  return (
    <SheetFrame testID="write-review-sheet" title={mine ? t('people.editReview') : t('people.writeReview')} onClose={onClose}>
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <TextField label={t('people.yourReview')} value={text} onChangeText={(v) => setText(v.slice(0, REVIEW_MAX))} multiline maxLength={REVIEW_MAX} />
        <Text style={{ color: colors.textMuted, fontSize: 11, textAlign: 'right' }}>{text.length}/{REVIEW_MAX}</Text>
        {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
        <Button title={t('people.submit')} disabled={!text.trim() || busy} onPress={submit} />
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
});
