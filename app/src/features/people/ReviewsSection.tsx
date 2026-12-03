import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { listReviews, Review } from '../../api/people';
import { useTheme } from '../../theme';
import { Avatar, Button, Stars } from '../../ui';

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
}

export const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export function ReviewRow({ review, onOpenProfile }: { review: Review; onOpenProfile: (id: number) => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View testID="review-row" style={[styles.row, { paddingVertical: spacing.sm }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${review.reviewerName} profile`} onPress={() => onOpenProfile(review.reviewerId)}>
        <Avatar size={36} initials={review.reviewerAvatar?.initials ?? review.reviewerName.slice(0, 2).toUpperCase()} color={review.reviewerAvatar?.color} />
      </Pressable>
      <View style={{ flex: 1, marginLeft: spacing.md, gap: 2 }}>
        <View style={styles.between}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${review.reviewerName} name`} onPress={() => onOpenProfile(review.reviewerId)}>
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{review.reviewerName}</Text>
          </Pressable>
          <Text style={{ color: colors.textMuted, fontSize: 11 }}>{shortDate(review.createdAt)}</Text>
        </View>
        <Stars value={review.stars} size={12} />
        {review.text ? <Text style={{ color: colors.text, fontSize: 14 }}>{review.text}</Text> : null}
      </View>
    </View>
  );
}

export function ReviewsSection({ api, userId, summary, version, onSeeAll, onWrite, onOpenProfile }: Props) {
  const { colors, spacing } = useTheme();
  const [items, setItems] = useState<Review[]>([]);
  const [failed, setFailed] = useState(false);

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
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 17 }}>Reviews</Text>
        {summary.count > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="See all reviews" onPress={onSeeAll}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>See all</Text>
          </Pressable>
        ) : null}
      </View>
      {summary.count > 0 ? (
        <View style={styles.avg}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 22 }}>{summary.average?.toFixed(1) ?? '0.0'}</Text>
          <Stars value={summary.average ?? 0} size={16} />
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>{summary.count} {summary.count === 1 ? 'review' : 'reviews'}</Text>
        </View>
      ) : (
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>No reviews yet.</Text>
      )}
      {failed ? <Text style={{ color: colors.danger }}>Could not load reviews.</Text> : null}
      {items.map((r) => (
        <ReviewRow key={r.id} review={r} onOpenProfile={onOpenProfile} />
      ))}
      {summary.canReview ? <Button variant="glass" title={summary.mine ? 'Edit your review' : 'Write a review'} onPress={onWrite} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  avg: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
