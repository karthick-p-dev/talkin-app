import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { listReviews, Review } from '../../api/people';
import { usePresence } from '../../realtime/presence';
import { useTheme } from '../../theme';
import { Avatar, Button, Icon } from '../../ui';
import { formatDate, useT } from '../../i18n';

export interface ReviewSummary {
  count: number;
  average: number | null;
  canReview: boolean;
  mine: Review | null;
}

interface Props {
  api: ApiClient;
  userId: number;
  summary: ReviewSummary;
  version: number;
  onSeeAll: () => void;
  onWrite: () => void;
  onOpenProfile: (id: number) => void;
  onHide?: (review: Review, hide: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDate(d, { month: 'short', day: 'numeric', year: 'numeric' });
};

interface RowProps {
  review: Review;
  online?: boolean;
  onOpenProfile: (id: number) => void;
  menu?: { label: string; danger?: boolean; onPress: () => void }[];
}

export function ReviewRow({ review, online, onOpenProfile, menu }: RowProps) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const hidden = !!review.hidden;
  return (
    <View testID="review-row" style={[styles.row, { paddingVertical: spacing.sm }]}>
      <View style={[styles.row, { flex: 1, opacity: hidden ? 0.5 : 1 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('people.openProfile', { name: review.reviewerName })} onPress={() => onOpenProfile(review.reviewerId)}>
          <Avatar size={36} initials={review.reviewerAvatar?.initials ?? review.reviewerName.slice(0, 2).toUpperCase()} color={review.reviewerAvatar?.color} online={online} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md, gap: 2 }}>
          <View style={styles.between}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('people.openName', { name: review.reviewerName })} onPress={() => onOpenProfile(review.reviewerId)}>
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{review.reviewerName}</Text>
            </Pressable>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>{shortDate(review.createdAt)}</Text>
          </View>
          {hidden ? <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{t('people.hidden')}</Text> : null}
          {review.text ? <Text style={{ color: colors.text, fontSize: 14 }}>{review.text}</Text> : null}
          {open ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              {menu?.map((m) => (
                <Pressable
                  key={m.label}
                  accessibilityRole="button"
                  accessibilityLabel={m.label}
                  style={[styles.chip, { borderColor: colors.glassBorder, backgroundColor: colors.fill }]}
                  onPress={() => {
                    setOpen(false);
                    if (m.danger) setConfirming(true);
                    else m.onPress();
                  }}
                >
                  <Text style={{ color: m.danger ? colors.danger : colors.text, fontSize: 13, fontWeight: '600' }}>{m.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {confirming ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              <Text style={{ color: colors.text, fontSize: 13 }}>{t('people.deleteConfirm')}</Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button size="sm" variant="danger" title={t('people.confirmDelete')} onPress={() => (setConfirming(false), menu?.find((m) => m.danger)?.onPress())} />
                <Button size="sm" variant="glass" title={t('common.cancel')} onPress={() => setConfirming(false)} />
              </View>
            </View>
          ) : null}
        </View>
      </View>
      {menu?.length ? (
        <View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('people.reviewMenu')} hitSlop={8} onPress={() => setOpen(!open)} style={{ paddingLeft: spacing.sm }}>
            <Icon name="ellipsis-horizontal" size={18} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function ReviewsSection({ api, userId, summary, version, onSeeAll, onWrite, onOpenProfile, onHide, onEdit, onDelete }: Props) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [items, setItems] = useState<Review[]>([]);
  const [failed, setFailed] = useState(false);
  const isOnline = usePresence(api, items.map((r) => r.reviewerId));

  useEffect(() => {
    let live = true;
    listReviews(api, userId, 0, 3).then(
      (l) => live && (setItems(l.slice(0, 3)), setFailed(false)),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, userId, version]);

  return (
    <View testID="reviews-section" style={{ gap: spacing.sm }}>
      <View style={styles.between}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 17 }}>{t('people.reviews')}</Text>
        {summary.count > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('people.seeAllReviews')} onPress={onSeeAll}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{t('people.seeAll')}</Text>
          </Pressable>
        ) : null}
      </View>
      {summary.count > 0 ? (
        <Text testID="review-count" style={{ color: colors.textMuted, fontSize: 13 }}>
          {t('people.reviewCount', { count: summary.count })}
        </Text>
      ) : (
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('people.reviewsNone')}</Text>
      )}
      {failed ? <Text style={{ color: colors.danger }}>{t('people.reviewsFailed')}</Text> : null}
      {items.map((r) => (
        <ReviewRow
          key={`${r.id}-${r.hidden ? 'h' : 'v'}`}
          review={r}
          online={isOnline(r.reviewerId)}
          onOpenProfile={onOpenProfile}
          menu={
            onHide
              ? [{ label: r.hidden ? t('people.unhide') : t('people.hide'), onPress: () => onHide(r, !r.hidden) }]
              : onEdit && onDelete && summary.mine?.id === r.id
                ? [
                    { label: t('people.edit'), onPress: onEdit },
                    { label: t('people.delete'), danger: true, onPress: onDelete },
                  ]
                : undefined
          }
        />
      ))}
      {summary.canReview ? <Button variant="glass" title={summary.mine ? t('people.editYourReview') : t('people.writeReview')} onPress={onWrite} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  chip: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  menu: { position: 'absolute', right: 0, top: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, zIndex: 5, minWidth: 110, overflow: 'hidden' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
