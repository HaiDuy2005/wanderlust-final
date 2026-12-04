import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TextInput, FlatList, ScrollView, Image, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, shadow, CATEGORIES } from '../theme';
import { useAuth } from '../context/AuthContext';
import { getDestinations, searchPosts, getRecentSearches, addRecentSearch, clearRecentSearches } from '../db/postRepo';
import { imageSource } from '../assets';
import { Chip, EmptyState, Loading, SectionTitle, StarRating } from '../components/UI';

export default function ExploreScreen({ navigation, route }) {
  const { user, version } = useAuth();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [category, setCategory] = useState('all');
  const [destinations, setDestinations] = useState([]);
  const [results, setResults] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const inputRef = useRef(null);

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

  // nút tìm kiếm ở Trang chủ -> focus ô tìm kiếm
  useEffect(() => {
    if (route.params?.focusSearch) setTimeout(() => inputRef.current?.focus(), 300);
  }, [route.params?.focusSearch]);

  // Tìm kiếm tức thời khi gõ (debounce 250ms)
  useEffect(() => {
    const kw = query.trim();
    if (!kw) {
      setSubmitted('');
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const [dests, posts] = await Promise.all([getDestinations({ keyword: kw }), searchPosts({ userId: user.id, keyword: kw })]);
      setResults({ dests, posts });
      setSubmitted(kw);
    }, 250);
    return () => clearTimeout(t);
  }, [query, user.id]);

  const submit = async () => {
    const kw = query.trim();
    if (!kw) return;
    await addRecentSearch(kw);
    setRecent(await getRecentSearches());
  };

  const cardW = (width - 16 * 2 - 12) / 2;
  const searching = query.trim().length > 0;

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
          placeholder="Bạn muốn đi đâu?"
          placeholderTextColor={colors.textMuted}
          style={s.searchInput}
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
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
            <EmptyState icon="search-outline" title="Không tìm thấy kết quả" text={`Không có điểm đến hoặc bài viết nào khớp với "${submitted || query}". Hãy thử từ khóa khác.`} />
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
          {recent.length > 0 && (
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
            <SectionTitle>Điểm đến nổi bật</SectionTitle>
            {destinations.length === 0 ? (
              <EmptyState icon="compass-outline" text="Chưa có điểm đến nào thuộc nhóm này." />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                {destinations.map((d) => (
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
