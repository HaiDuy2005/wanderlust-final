import React, { useState, useCallback, useRef } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '../theme';
import { useAuth } from '../context/AuthContext';
import { getFeed } from '../db/postRepo';
import PostCard from '../components/PostCard';
import { EmptyState, Loading, Button } from '../components/UI';
import usePostActions from '../utils/usePostActions';

const PAGE = 5;

export default function HomeScreen({ navigation }) {
  const { user, version, syncNow } = useAuth();
  const [sort, setSort] = useState('foryou');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const feedRequest = useRef(null);

  const { toggleSave, toggleLike } = usePostActions(setPosts);

  const load = useCallback(
    async ({ keepCount = false } = {}) => {
      const previous = feedRequest.current;
      const sameSort = previous?.sort === sort;
      const count = sameSort ? previous.count : 0;
      const limit = keepCount ? Math.max(count, PAGE) : PAGE;
      const request = { sort, count, loading: true, paging: false, hasMore: false };
      feedRequest.current = request;
      if (!sameSort) setLoading(true);
      setLoadingMore(false);
      setError(null);
      try {
        const rows = await getFeed({ userId: user.id, sort, limit, offset: 0 });
        if (feedRequest.current !== request) return;
        request.count = rows.length;
        request.hasMore = rows.length === limit;
        setPosts(rows);
      } catch {
        if (feedRequest.current === request) setError('Không tải được bảng tin.');
      } finally {
        if (feedRequest.current === request) {
          request.loading = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [user.id, sort]
  );

  useFocusEffect(
    useCallback(() => {
      load({ keepCount: true });
    }, [load, version])
  );

  const loadMore = async () => {
    const request = feedRequest.current;
    if (request?.sort !== sort || request.loading || request.paging || !request.hasMore) return;
    request.paging = true;
    setLoadingMore(true);
    try {
      const rows = await getFeed({ userId: user.id, sort, limit: PAGE, offset: request.count });
      if (feedRequest.current !== request) return;
      request.count += rows.length;
      request.hasMore = rows.length === PAGE;
      setPosts((p) => [...p, ...rows]);
    } catch {
      // Giữ các bài đã tải để người dùng có thể tiếp tục cuộn hoặc kéo để tải lại.
    } finally {
      if (feedRequest.current === request) {
        request.paging = false;
        setLoadingMore(false);
      }
    }
  };

  const openAuthorProfile = useCallback(
    (post) => {
      if (post.user_id === user.id) navigation.navigate('Cá nhân');
      else if (post.author_remote_id) navigation.navigate('FriendProfile', { personId: post.author_remote_id });
    },
    [navigation, user.id]
  );

  const renderItem = useCallback(
    ({ item }) => (
      <PostCard
        post={item}
        onPress={() => navigation.navigate('PostDetail', { id: item.id })}
        onAuthorPress={item.user_id === user.id || item.author_remote_id ? openAuthorProfile : undefined}
        onComment={() => navigation.navigate('PostDetail', { id: item.id, focusComments: true })}
        onToggleSave={toggleSave}
        onToggleLike={toggleLike}
      />
    ),
    [navigation, openAuthorProfile, toggleSave, toggleLike, user.id]
  );

  const Header = (
    <View>
      <View style={s.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={s.logo}>
            <Ionicons name="navigate" size={16} color="#fff" />
          </View>
          <Text style={s.brand}>Wanderlust</Text>
        </View>
        <TouchableOpacity style={s.iconBtn} onPress={() => navigation.navigate('Khám phá', { focusSearch: Date.now() })}>
          <Ionicons name="search-outline" size={22} color={colors.text} />
        </TouchableOpacity>
      </View>
      <Text style={s.hello}>Chào buổi sáng, {user.name.split(' ').slice(-1)[0]}</Text>
      <Text style={s.h1}>Hôm nay bạn muốn đi đâu?</Text>
      <View style={s.tabs}>
        {[
          ['foryou', 'Dành cho bạn'],
          ['latest', 'Mới nhất'],
        ].map(([key, label]) => (
          <TouchableOpacity key={key} onPress={() => setSort(key)} style={[s.tab, sort === key && s.tabActive]}>
            <Text style={[s.tabText, sort === key && { color: colors.text, fontWeight: '700' }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {loading ? (
        <Loading text="Đang tải bảng tin..." />
      ) : error ? (
        <EmptyState icon="alert-circle-outline" title="Có lỗi xảy ra" text={error} action={<Button title="Thử lại" onPress={() => load()} />} />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => String(p.id)}
          renderItem={renderItem}
          ListHeaderComponent={Header}
          ListEmptyComponent={
            <EmptyState
              icon="images-outline"
              title="Chưa có bài viết nào"
              text="Hãy là người đầu tiên chia sẻ hành trình của mình."
              action={<Button title="Tạo bài viết" onPress={() => navigation.navigate('Tạo bài')} />}
            />
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} style={{ marginVertical: 16 }} /> : <View style={{ height: 12 }} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                const request = feedRequest.current;
                setRefreshing(true);
                syncNow().finally(() => {
                  if (feedRequest.current === request) load();
                });
              }}
              tintColor={colors.primary}
            />
          }
          // Tối ưu FlatList
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={7}
          removeClippedSubviews
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 },
  logo: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  brand: { fontSize: 22, fontFamily: fonts.serif, fontWeight: '700', color: colors.primary },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  hello: { paddingHorizontal: 16, marginTop: 16, color: colors.textMuted, fontSize: 14 },
  h1: { paddingHorizontal: 16, fontSize: 28, fontFamily: fonts.serif, fontWeight: '700', color: colors.text, marginTop: 2, lineHeight: 36 },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, marginVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { paddingVertical: 10, marginRight: 24, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { fontSize: 15, color: colors.textMuted },
});
