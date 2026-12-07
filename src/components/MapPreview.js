import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, radius } from '../theme';
import { hasMapCoordinate } from '../utils/maps';
import TravelMap from './TravelMap';

// Bản đồ thu nhỏ hiển thị vị trí của bài viết (không cho cuộn để dễ lướt trong ScrollView)
export default function MapPreview({ latitude, longitude, title, height = 160 }) {
  const [unavailable, setUnavailable] = useState(false);
  const point = { id: 'preview', latitude, longitude, title: title || 'Vị trí bài viết' };

  if (!hasMapCoordinate(point)) {
    return (
      <View style={[s.box, { height, alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>Chưa có tọa độ</Text>
      </View>
    );
  }
  if (unavailable) {
    return (
      <TouchableOpacity style={s.placeholder} onPress={() => setUnavailable(false)} accessibilityRole="button">
        <Text style={s.placeholderText}>Không tải được bản đồ. Chạm để thử lại.</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View style={[s.box, { height }]}>
      <TravelMap points={[point]} onError={() => setUnavailable(true)} />
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.sage, borderWidth: 1, borderColor: colors.border },
  placeholder: { borderRadius: radius.md, backgroundColor: colors.sage, padding: 12 },
  placeholderText: { color: colors.textMuted, fontSize: 13 },
});
