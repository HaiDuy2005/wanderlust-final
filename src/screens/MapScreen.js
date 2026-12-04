import React, { useState, useCallback, useRef } from 'react';
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import MapView, { Marker } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, shadow } from '../theme';
import { useAuth } from '../context/AuthContext';
import { getPostsWithLocation } from '../db/postRepo';
import { imageSource } from '../assets';
import { Button, EmptyState, Loading, StarRating } from '../components/UI';
import { getCurrentPlace } from '../utils/media';
import { notify } from '../utils/notify';

const VN = { latitude: 15.9, longitude: 107.5, latitudeDelta: 14, longitudeDelta: 14 };

// Bản đồ hành trình: mỗi marker là toạ độ GPS gắn với một bài viết.
// route.params.userId: chỉ hiển thị hành trình của một người dùng (bản đồ cá nhân)
export default function MapScreen({ navigation, route }) {
  const { user, version } = useAuth();
  const insets = useSafeAreaInsets();
  const onlyUser = route.params?.userId;
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState('map'); // 'map' | 'list'
  const [me, setMe] = useState(null);
  const mapRef = useRef(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        let list = await getPostsWithLocation(user.id);
        if (onlyUser) list = list.filter((p) => p.user_id === onlyUser);
        setPosts(list);
        setLoading(false);
        if (list.length && mapRef.current) {
          setTimeout(
            () =>
              mapRef.current?.fitToCoordinates(
                list.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
                { edgePadding: { top: 120, right: 60, bottom: 220, left: 60 }, animated: true }
              ),
            500
          );
        }
      })();
    }, [user.id, onlyUser, version])
  );

  const locateMe = async () => {
    const res = await getCurrentPlace();
    if (res.status === 'ok') {
      const c = { latitude: res.latitude, longitude: res.longitude };
      setMe(c);
      mapRef.current?.animateToRegion({ ...c, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 600);
    } else if (res.status === 'denied') {
      notify('Chưa được cấp quyền vị trí.');
      Linking.openSettings();
    } else {
      notify('Không xác định được vị trí hiện tại.');
    }
  };

  const places = new Set(posts.map((p) => p.destination)).size;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {loading ? (
        <Loading />
      ) : mode === 'map' ? (
        <>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            initialRegion={VN}
            showsUserLocation={!!me}
            toolbarEnabled={false}
            onPress={() => setSelected(null)}
          >
            {posts.map((p) => (
              <Marker
                key={p.id}
                coordinate={{ latitude: p.latitude, longitude: p.longitude }}
                title={p.destination}
                pinColor={selected?.id === p.id ? colors.accent : colors.primary}
                onPress={() => setSelected(p)}
              />
            ))}
          </MapView>

          <View style={[s.top, { top: insets.top + 8 }]} pointerEvents="box-none">
            <TouchableOpacity style={s.round} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <View style={s.titleCard}>
              <Text style={s.kicker}>NHẬT KÝ BẢN ĐỒ</Text>
              <Text style={s.title}>{places} vùng đất đã đi qua</Text>
            </View>
          </View>

          <TouchableOpacity style={[s.round, s.locate, { bottom: selected ? 190 : 100 }]} onPress={locateMe}>
            <Ionicons name="locate" size={22} color={colors.primary} />
          </TouchableOpacity>

          {posts.length === 0 && (
            <View style={s.emptyOverlay}>
              <EmptyState icon="map-outline" title="Chưa có địa điểm nào" text="Tạo bài viết có tọa độ GPS để ghim lên bản đồ." />
            </View>
          )}

          {selected && (
            <TouchableOpacity activeOpacity={0.9} style={[s.sheet, { bottom: 90 }]} onPress={() => navigation.navigate('PostDetail', { id: selected.id })}>
              <Image source={imageSource(selected.images[0])} style={s.sheetImg} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.sheetTag}>{selected.destination.toUpperCase()}</Text>
                <Text style={s.sheetTitle} numberOfLines={2}>
                  {selected.title}
                </Text>
                <StarRating value={selected.rating} size={12} />
                <Text style={s.link}>Xem bài viết →</Text>
              </View>
            </TouchableOpacity>
          )}
        </>
      ) : (
        <SafeAreaView style={{ flex: 1 }}>
          <View style={{ height: 64 }} />
          <FlatList
            data={posts}
            keyExtractor={(p) => String(p.id)}
            contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
            ListEmptyComponent={<EmptyState icon="map-outline" title="Chưa có địa điểm nào" text="Tạo bài viết có tọa độ GPS để ghim lên bản đồ." />}
            renderItem={({ item }) => (
              <TouchableOpacity style={s.listRow} onPress={() => navigation.navigate('PostDetail', { id: item.id })}>
                <Image source={imageSource(item.images[0])} style={s.sheetImg} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={s.sheetTag}>{item.destination.toUpperCase()}</Text>
                  <Text style={s.sheetTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          />
          <View style={[s.top, { top: 8 }]}>
            <TouchableOpacity style={s.round} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <View style={s.titleCard}>
              <Text style={s.title}>{posts.length} địa điểm</Text>
            </View>
          </View>
        </SafeAreaView>
      )}

      {/* chuyển Bản đồ / Danh sách */}
      <View style={[s.toggle, { bottom: Math.max(insets.bottom, 16) + 8 }]}>
        {[
          ['map', 'map-outline', 'Bản đồ'],
          ['list', 'list-outline', 'Danh sách'],
        ].map(([key, icon, label]) => (
          <TouchableOpacity key={key} style={[s.toggleBtn, mode === key && { backgroundColor: colors.primary }]} onPress={() => setMode(key)}>
            <Ionicons name={icon} size={16} color={mode === key ? '#fff' : colors.text} />
            <Text style={[s.toggleText, mode === key && { color: '#fff' }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'flex-start' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow },
  titleCard: { marginLeft: 10, backgroundColor: '#fff', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 8, ...shadow },
  kicker: { fontSize: 9, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  title: { fontSize: 16, fontFamily: fonts.serif, fontWeight: '700', color: colors.text },
  locate: { position: 'absolute', right: 16 },
  emptyOverlay: { position: 'absolute', left: 24, right: 24, top: '30%', backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: radius.lg },
  sheet: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', backgroundColor: '#fff', borderRadius: radius.lg, padding: 12, ...shadow },
  sheetImg: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.sage },
  sheetTag: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, color: colors.accent },
  sheetTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginVertical: 2 },
  link: { marginTop: 4, color: colors.primary, fontWeight: '700', fontSize: 12 },
  listRow: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: radius.md, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  toggle: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', backgroundColor: '#fff', borderRadius: radius.full, padding: 4, ...shadow },
  toggleBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 40, borderRadius: radius.full },
  toggleText: { marginLeft: 6, fontSize: 13, fontWeight: '600', color: colors.text },
});
