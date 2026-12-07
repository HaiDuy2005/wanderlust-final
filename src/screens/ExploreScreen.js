import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TextInput, FlatList, ScrollView, Image, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, shadow, CATEGORIES } from '../theme';
import { useAuth } from '../context/AuthContext';
import { getDestinations, getNearbyDestinations, searchPosts, getRecentSearches, addRecentSearch, clearRecentSearches, NEARBY_RADIUS_KM } from '../db/postRepo';
import { hasMapCoordinate } from '../utils/maps';
import { getCurrentPlace } from '../utils/media';
import { imageSource } from '../assets';
import { Chip, EmptyState, Loading, SectionTitle, StarRating } from '../components/UI';

const LOCATION_MESSAGES = {
  denied: 'Bạn có thể cho phép truy cập vị trí để xem các điểm đến gần mình.',
  disabled: 'Hãy bật dịch vụ vị trí để xem các điểm đến gần bạn.',
  error: 'Chưa xác định được vị trí. Bạn có thể thử lại.',
};

function formatDistance(distanceKm) {
  if (distanceKm < 0.1) return 'Dưới 100 m';
  if (distanceKm < 1) return 'Khoảng ' + Math.round(distanceKm * 1000) + ' m';
  return 'Khoảng ' + distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' km';
}

export default function ExploreScreen({ navigation, route }) {
  const { user, version } = useAuth();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');

  const [category, setCategory] = useState('all');
  const [destinations, setDestinations] = useState([]);
  const [searchResult, setSearchResult] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const inputRef = useRef(null);
  const [origin, setOrigin] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [nearby, setNearby] = useState(null);

  const loadDestinations = useCallback(async () => {
    setDestinations(await getDestinations({ category }));
    setRecent(await getRecentSearches());
    setLoading(false);
  }, [category]);

  useFocusEffect(
    useCallback(() => {
      loadDestinations();
    }, [loadDestinations, version])
  );

  useFocusEffect(
    useCallback(() => {
      if (!origin) return undefined;

      let active = true;
      getNearbyDestinations({ origin, category }).then(
        (items) => {
          if (active) setNearby({ category, items });
        },
        () => {
          if (active) {
            setOrigin(null);
            setNearby(null);
            setLocationMessage('Không tải được điểm đến gần bạn. Hãy thử lại.');
          }
        }
      );

      return () => { active = false; };
    }, [origin, category, version])
  );

  const toggleNearby = async () => {
    if (origin) {
      setOrigin(null);
      setNearby(null);
      return;
    }

    setLocationMessage('');
    setLocating(true);
    let timer;
    try {
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => resolve({ status: 'error' }), 15000);
      });
      const place = await Promise.race([getCurrentPlace({ includeAddress: false }), timeout]);
      if (place.status === 'ok' && hasMapCoordinate(place)) {
        setOrigin(place);
      } else {
        setLocationMessage(LOCATION_MESSAGES[place.status] || LOCATION_MESSAGES.error);
      }
    } finally {
      clearTimeout(timer);
      setLocating(false);
    }
  };

  // nút tìm kiếm ở Trang chủ -> focus ô tìm kiếm
  useEffect(() => {
    if (route.params?.focusSearch) setTimeout(() => inputRef.current?.focus(), 300);
  }, [route.params?.focusSearch]);

  // Tìm kiếm tức thời khi gõ (debounce 250ms)
  useEffect(() => {
    const kw = query.trim();
    if (!kw) {
      setSearchResult(null);
      return;
    }
    let active = true;
    const t = setTimeout(async () => {
      try {
        const [dests, posts] = await Promise.all([
          origin ? getNearbyDestinations({ origin, category, keyword: kw }) : getDestinations({ keyword: kw }),
          searchPosts({ userId: user.id, keyword: kw, origin, category }),
        ]);
        if (active) setSearchResult({ keyword: kw, origin, category, dests, posts });
      } catch {
        if (active) setSearchResult({ keyword: kw, origin, category, error: true });
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [query, user.id, origin, category]);

  const submit = async () => {
    const kw = query.trim();
    if (!kw) return;
    await addRecentSearch(kw);
    setRecent(await getRecentSearches());
  };

  const cardW = (width - 16 * 2 - 12) / 2;
  const keyword = query.trim();
  const searching = keyword.length > 0;
  const results = searchResult?.keyword === keyword && searchResult.origin === origin &&
    searchResult.category === category ? searchResult : null;
  const nearbyItems = origin && nearby?.category === category ? nearby.items : null;
  const displayedDestinations = origin ? (nearbyItems ?? []) : destinations;
  const nearbyRange = 'trong bán kính ' + NEARBY_RADIUS_KM + ' km';
  const nearbyMessage = origin
    ? nearbyItems == null ? 'Đang tìm điểm đến gần bạn…' : 'Khoảng cách đường chim bay, ' + nearbyRange + '.'
    : locationMessage;

  const openDestination = (name) => {
    setQuery(name);
    addRecentSearch(name).then(() => getRecentSearches().then(setRecent));
  };

  const DestCard = ({ item }) => (
    <TouchableOpacity activeOpacity={0.9} style={[s.card, { width: cardW }]} onPress={() => openDestination(item.destination)}>
      <Image source={imageSource(item.cover)} style={{ width: cardW, height: cardW * 1.1 }} />
      <View style={s.ratingPill}>
        <Ionicons name="star" size={11} color={colors.accent} />
        <Text style={s.ratingText}>{item.avg_rating}</Text>
      </View>
      <View style={{ padding: 10 }}>
        <Text style={s.cardTitle} numberOfLines={1}>
          {item.destination}
        </Text>
        {item.distanceKm != null && <Text style={s.cardSub}>{formatDistance(item.distanceKm)}</Text>}
        <Text style={s.cardSub}>{item.post_count} bài viết</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.head}>
        <Text style={s.title}>Khám phá</Text>
        <TouchableOpacity style={s.mapBtn} onPress={() => navigation.navigate('Map')}>
          <Ionicons name="map-outline" size={20} color={colors.primary} />
          <Text style={s.mapBtnText}>Bản đồ</Text>
        </TouchableOpacity>
      </View>

      <View style={s.searchBox}>
        <Ionicons name="search-outline" size={20} color={colors.textMuted} />
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={submit}
          returnKeyType="search"
          placeholder={origin ? 'Tìm ' + nearbyRange : 'Bạn muốn đi đâu?'}
          placeholderTextColor={colors.textMuted}
          style={s.searchInput}
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {loading || (searching && !results) ? (
        <Loading />
      ) : searching ? (
        <FlatList
          data={results.posts || []}
          keyExtractor={(p) => String(p.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          ListHeaderComponent={
            results.dests && results.dests.length > 0 ? (
              <View style={{ marginBottom: 12 }}>
                <SectionTitle>Điểm đến</SectionTitle>
                <FlatList
                  data={results.dests}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(d) => d.destination}
                  renderItem={({ item }) => (
                    <View style={{ marginRight: 12 }}>
                      <DestCard item={item} />
                    </View>
                  )}
                />
                <View style={{ height: 20 }} />
                <SectionTitle>Bài viết liên quan</SectionTitle>
              </View>
            ) : null
          }
          ListEmptyComponent={
            !results.dests?.length && (
              <EmptyState
                icon="search-outline"
                title={results.error ? 'Không tải được kết quả' : 'Không tìm thấy kết quả'}
                text={results.error
                  ? 'Hãy thử tìm lại.'
                  : 'Không có điểm đến hoặc bài viết nào khớp với "' + keyword + '"' + (origin ? ' ' + nearbyRange : '') + '.'}
              />
            )
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={s.row} activeOpacity={0.85} onPress={() => navigation.navigate('PostDetail', { id: item.id })}>
              <Image source={imageSource(item.images[0])} style={s.rowImg} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.rowDest}>{item.destination.toUpperCase()}</Text>
                <Text style={s.rowTitle} numberOfLines={2}>
                  {item.title}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                  <StarRating value={item.rating} size={12} />
                  <Text style={s.cardSub}> · {item.author_name}</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
          {!origin && recent.length > 0 && (
            <View style={{ paddingHorizontal: 16, marginTop: 8 }}>
              <SectionTitle
                right={
                  <TouchableOpacity
                    onPress={async () => {
                      await clearRecentSearches();
                      setRecent([]);
                    }}
                  >
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>Xóa</Text>
                  </TouchableOpacity>
                }
              >
                Tìm kiếm gần đây
              </SectionTitle>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {recent.map((k) => (
                  <View key={k} style={{ marginBottom: 8 }}>
                    <Chip label={k} icon="time-outline" onPress={() => setQuery(k)} />
                  </View>
                ))}
              </View>
            </View>
          )}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, marginTop: 12 }}>
            {CATEGORIES.map((c) => (
              <Chip key={c.key} label={c.label} active={category === c.key} onPress={() => setCategory(c.key)} />
            ))}
          </ScrollView>

          <View style={{ paddingHorizontal: 16, marginTop: 20 }}>
            <SectionTitle
              right={
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: Boolean(origin), disabled: locating, busy: locating }}
                  onPress={toggleNearby}
                  disabled={locating}
                  style={[s.mapBtn, origin && s.nearbyActive]}
                >
                  <Ionicons name="locate-outline" size={18} color={origin ? colors.surface : colors.primary} />
                  <Text style={[s.mapBtnText, origin && s.nearbyActiveText]}>
                    {locating ? 'Đang định vị…' : 'Gần tôi'}
                  </Text>
                </TouchableOpacity>
              }
            >
              {origin ? 'Gần bạn nhất' : 'Điểm đến nổi bật'}
            </SectionTitle>
            {nearbyMessage ? (
              <Text accessibilityLiveRegion="polite" role="status" style={s.nearbyMessage}>{nearbyMessage}</Text>
            ) : null}
            {origin && nearbyItems == null ? null : displayedDestinations.length === 0 ? (
              <EmptyState icon="compass-outline" text={origin
                ? 'Chưa có điểm đến nào thuộc nhóm này ' + nearbyRange + '.'
                : 'Chưa có điểm đến nào thuộc nhóm này.'}
              />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                {displayedDestinations.map((d) => (
                  <View key={d.destination} style={{ marginBottom: 12 }}>
                    <DestCard item={d} />
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 },
  title: { fontSize: 30, fontFamily: fonts.serif, fontWeight: '700', color: colors.text },
  mapBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.sage, paddingHorizontal: 12, height: 40, borderRadius: radius.full },
  mapBtnText: { marginLeft: 6, color: colors.primary, fontWeight: '700', fontSize: 13 },
  nearbyActive: { backgroundColor: colors.primary },
  nearbyActiveText: { color: colors.surface },
  nearbyMessage: { color: colors.textMuted, fontSize: 13, marginBottom: 12 },
  searchBox: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginVertical: 14, paddingHorizontal: 14, height: 52, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 15, color: colors.text },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  cardTitle: { fontSize: 17, fontFamily: fonts.serif, fontWeight: '700', color: colors.text },
  cardSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  ratingPill: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.95)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
  ratingText: { fontSize: 12, fontWeight: '700', marginLeft: 3, color: colors.text },
  row: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  rowImg: { width: 84, height: 84, borderRadius: radius.md },
  rowDest: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, color: colors.accent },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 2 },
});
