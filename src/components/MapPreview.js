import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { colors, radius } from '../theme';

// Bản đồ thu nhỏ hiển thị vị trí của bài viết (không cho cuộn để dễ lướt trong ScrollView)
export default function MapPreview({ latitude, longitude, title, height = 160 }) {
  if (latitude == null || longitude == null) {
    return (
      <View style={[s.box, { height, alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>Chưa có tọa độ</Text>
      </View>
    );
  }
  return (
    <View style={[s.box, { height }]}>
      <MapView
        style={StyleSheet.absoluteFill}
        region={{ latitude, longitude, latitudeDelta: 0.04, longitudeDelta: 0.04 }}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        liteMode
      >
        <Marker coordinate={{ latitude, longitude }} title={title} pinColor={colors.primary} />
      </MapView>
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.sage, borderWidth: 1, borderColor: colors.border },
});
