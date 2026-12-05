import { useRef, useState } from 'react';
import { FlatList, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { MomentPhoto } from '../../api/moments';
import { useT } from '../../i18n';
import { Icon } from '../../ui';

interface Props {
  api: ApiClient;
  photos: MomentPhoto[];
  start: number;
  onClose: () => void;
}

// Full-screen, swipe between photos.
export function PhotoViewer({ api, photos, start, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const t = useT();
  const [index, setIndex] = useState(start);
  const ref = useRef<FlatList<MomentPhoto>>(null);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View testID="photo-viewer" style={styles.root}>
        <FlatList
          ref={ref}
          data={photos}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(p) => p.id}
          initialScrollIndex={start}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <View style={{ width, height, justifyContent: 'center' }}>
              <Image source={{ uri: api.url(item.url) }} style={{ width, height: height * 0.8 }} resizeMode="contain" />
            </View>
          )}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={t('moments.viewer.close')} onPress={onClose} style={styles.close}>
          <Icon name="close" size={22} color="#FFFFFF" />
        </Pressable>
        {photos.length > 1 ? (
          <View style={styles.count}>
            <Text testID="viewer-count" style={{ color: '#FFFFFF', fontWeight: '600' }}>{t('moments.viewer.count', { index: index + 1, total: photos.length })}</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  close: { position: 'absolute', top: 48, right: 16, width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center' },
});
