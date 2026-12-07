import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme';
import { hasMapCoordinate } from '../utils/maps';

export default function MapPreview({ latitude, longitude, title, height = 160 }) {
  if (!hasMapCoordinate({ latitude, longitude })) {
    return (
      <View style={[s.box, { height }]}>
        <Text style={s.placeholder}>Chưa có tọa độ</Text>
      </View>
    );
  }

  const span = 0.012;
  const bounds = [
    Math.max(-180, longitude - span), Math.max(-90, latitude - span),
    Math.min(180, longitude + span), Math.min(90, latitude + span),
  ];
  const marker = [latitude, longitude].join(',');
  const source = 'https://www.openstreetmap.org/export/embed.html?layer=mapnik&bbox=' +
    encodeURIComponent(bounds.join(',')) + '&marker=' + encodeURIComponent(marker);
  return (
    <View style={[s.box, { height }]}>
      <iframe
        title={title || 'Vị trí bài viết'}
        src={source}
        loading="lazy"
        width="100%"
        height="100%"
        style={{ border: 0 }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.sage, borderWidth: 1, borderColor: colors.border },
  placeholder: { color: colors.textMuted, fontSize: 13 },
});
