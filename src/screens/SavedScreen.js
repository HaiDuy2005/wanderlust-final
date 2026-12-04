import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, FlatList, Image, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, shadow } from '../theme';
import { useAuth } from '../context/AuthContext';
import { getSavedPosts } from '../db/postRepo';
import { imageSource } from '../assets';
import { EmptyState, Loading, StarRating, Button } from '../components/UI';
import usePostActions from '../utils/usePostActions';
import { normalizeText } from '../utils/format';

export default function SavedScreen({ navigation }) {
  const { user, version } = useAuth();
  const { width } = useWindowDimensions();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [grid, setGrid] = useState(true);
  // Bỏ lưu -> xóa khỏi danh sách ngay
  const { toggleSave } = usePostActions(setPosts, { removeOnUnsave: true });

  useFocusEffect(
    useCallback(() => {
      // Đọc trực tiếp từ SQLite -> dùng được cả khi không có Internet
      getSavedPosts(user.id).then((r) => {
        setPosts(r);
        setLoading(false);
      });
    }, [user.id, version])
  );

  const kw = normalizeText(query);
  const data = kw ? posts.filter((p) => normalizeText(p.destination).includes(kw) || normalizeText(p.title).includes(kw)) : posts;
  const cardW = (width - 16 * 2 - 12) / 2;

  const renderGrid = ({ item }) => (
    <TouchableOpacity activeOpacity={0.9} style={[s.card, { width: cardW }]} onPress={() => navigation.navigate('PostDetail', { id: item.id })}>
      <Image source={imageSource(item.images[0])} style={{ width: cardW, height: cardW * 1.1 }} />
      <TouchableOpacity style={s.bm} onPress={() => toggleSave(item)} hitSlop={8}>
        <Ionicons name="bookmark" size={18} color={colors.primary} />
      </TouchableOpacity>
      <View style={{ padding: 10 }}>
        <Text style={s.dest} numberOfLines={1}>{item.destination}</Text>
        <Text style={s.titleSm} numberOfLines={2}>{item.title}</Text>
        <StarRating value={item.rating} size={12} />
      </View>
    </TouchableOpacity>
  );

  const renderList = ({ item }) => (
    <TouchableOpacity activeOpacity={0.9} style={s.row} onPress={() => navigation.navigate('PostDetail', { id: item.id })}>
      <Image source={imageSource(item.images[0])} style={s.rowImg} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={s.dest}>{item.destination}</Text>
        <Text style={s.titleSm} numberOfLines={2}>{item.title}</Text>
        <StarRating value={item.rating} size={12} />
      </View>
      <TouchableOpacity onPress={() => toggleSave(item)} hitSlop={8}>
        <Ionicons name="bookmark" size={22} color={colors.primary} />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.head}>
        <View>
          <Text style={s.title}>Bộ sưu tập</Text>
          <Text style={s.count}>{posts.length} bài viết đã lưu</Text>
        </View>
        <TouchableOpacity style={s.toggle} onPress={() => setGrid((g) => !g)}>
          <Ionicons name={grid ? 'list-outline' : 'grid-outline'} size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {posts.length > 0 && (
        <View style={s.search}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Tìm trong bài đã lưu" placeholderTextColor={colors.textMuted} style={s.input} />
        </View>
      )}

      {loading ? (
        <Loading />
      ) : posts.length === 0 ? (
        <EmptyState
          icon="bookmark-outline"
          title="Chưa có bài viết nào"
          text="Bạn chưa lưu bài viết nào. Hãy khám phá và lưu lại những hành trình yêu thích."
          action={<Button title="Khám phá ngay" onPress={() => navigation.navigate('Khám phá')} />}
        />
      ) : (
        <FlatList
          key={grid ? 'grid' : 'list'}
          data={data}
          numColumns={grid ? 2 : 1}
          keyExtractor={(p) => String(p.id)}
          renderItem={grid ? renderGrid : renderList}
          columnWrapperStyle={grid ? { justifyContent: 'space-between', marginBottom: 12 } : undefined}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          ListEmptyComponent={<EmptyState icon="search-outline" text={`Không có bài đã lưu nào khớp "${query}".`} />}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 },
  title: { fontSize: 30, fontFamily: fonts.serif, fontWeight: '700', color: colors.text },
  count: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  toggle: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 14, paddingHorizontal: 12, height: 46, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, marginLeft: 8, color: colors.text, fontSize: 14 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  bm: { position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  dest: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: colors.accent, textTransform: 'uppercase' },
  titleSm: { fontSize: 14, fontWeight: '700', color: colors.text, marginVertical: 3 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  rowImg: { width: 80, height: 80, borderRadius: radius.md },
});
