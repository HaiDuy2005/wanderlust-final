import React, { useState, useCallback } from 'react';
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadow, fonts } from '../theme';
import { imageSource } from '../assets';
import { Avatar, StarRating } from './UI';
import { timeAgo } from '../utils/format';

// Carousel ảnh nằm trong thẻ bài viết, có chỉ báo trang
export function ImageCarousel({ images, height = 280, width, onPress, radiusValue = 0 }) {
  const { width: screenW } = useWindowDimensions();
  const w = width ?? screenW;
  const [index, setIndex] = useState(0);
  const onScroll = useCallback(
    (e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / w)),
    [w]
  );
  return (
    <View style={{ width: w, height, borderRadius: radiusValue, overflow: 'hidden', backgroundColor: colors.sage }}>
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(u, i) => `${u}-${i}`}
        onScroll={onScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, i) => ({ length: w, offset: w * i, index: i })}
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={onPress ? 0.9 : 1} onPress={onPress}>
            <Image source={imageSource(item)} style={{ width: w, height }} resizeMode="cover" />
          </TouchableOpacity>
        )}
      />
      {images.length > 1 && (
        <>
          <View style={s.counter}>
            <Ionicons name="images-outline" size={12} color="#fff" />
            <Text style={s.counterText}>
              {index + 1}/{images.length}
            </Text>
          </View>
          <View style={s.dots}>
            {images.map((_, i) => (
              <View key={i} style={[s.dot, i === index && s.dotActive]} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function PostCard({ post, onPress, onAuthorPress, onToggleSave, onToggleLike, onComment }) {
  const { width } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const cardW = width - 32;
  const long = post.content.length > 120;

  return (
    <View style={[s.card, { width: cardW }]}>
      <TouchableOpacity
        style={s.head}
        disabled={!onAuthorPress}
        accessibilityRole={onAuthorPress ? 'button' : undefined}
        accessibilityLabel={onAuthorPress ? `Xem trang cá nhân của ${post.author_name}` : undefined}
        onPress={onAuthorPress ? () => onAuthorPress(post) : undefined}
      >
        <Avatar name={post.author_name} uri={post.author_avatar} size={40} />
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Text style={s.author}>{post.author_name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="location-outline" size={12} color={colors.textMuted} />
            <Text style={s.meta} numberOfLines={1}>
              {' '}
              {post.destination} · {timeAgo(post.created_at)}
            </Text>
          </View>
        </View>
      </TouchableOpacity>

      <ImageCarousel images={post.images} width={cardW} height={cardW * 1.05} onPress={onPress} />

      <View style={s.body}>
        <View style={s.rowBetween}>
          <Text style={s.tag}>{post.destination.toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <StarRating value={post.rating} size={14} />
          </View>
        </View>
        <TouchableOpacity onPress={onPress} activeOpacity={0.8}>
          <Text style={s.title}>{post.title}</Text>
        </TouchableOpacity>
        <Text style={s.content} numberOfLines={expanded ? undefined : 3}>
          {post.content}
        </Text>
        {long && (
          <TouchableOpacity onPress={() => setExpanded((e) => !e)} hitSlop={8}>
            <Text style={s.more}>{expanded ? 'Thu gọn' : 'Xem thêm'}</Text>
          </TouchableOpacity>
        )}
        {post.address ? (
          <View style={[s.gps]}>
            <Ionicons name="navigate-outline" size={12} color={colors.primary} />
            <Text style={s.gpsText} numberOfLines={1}>
              {' '}
              {post.latitude?.toFixed(4)}, {post.longitude?.toFixed(4)} · {post.address}
            </Text>
          </View>
        ) : null}

        <View style={s.actions}>
          <TouchableOpacity style={s.action} onPress={() => onToggleLike(post)} hitSlop={8}>
            <Ionicons name={post.is_liked ? 'heart' : 'heart-outline'} size={24} color={post.is_liked ? colors.error : colors.text} />
            <Text style={s.actionText}>{post.like_count}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.action} onPress={() => onComment(post)} hitSlop={8}>
            <Ionicons name="chatbubble-outline" size={22} color={colors.text} />
            <Text style={s.actionText}>{post.comment_count}</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={() => onToggleSave(post)} hitSlop={8}>
            <Ionicons name={post.is_saved ? 'bookmark' : 'bookmark-outline'} size={24} color={post.is_saved ? colors.primary : colors.text} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

// memo để FlatList không render lại thẻ không đổi
export default React.memo(PostCard);

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', marginBottom: 20, alignSelf: 'center', ...shadow },
  head: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  author: { fontSize: 14, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, flexShrink: 1 },
  body: { padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  tag: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, fontFamily: fonts.serif, lineHeight: 27, marginBottom: 6 },
  content: { fontSize: 14, lineHeight: 21, color: colors.textMuted },
  more: { color: colors.primary, fontWeight: '700', fontSize: 13, marginTop: 4 },
  gps: { flexDirection: 'row', alignItems: 'center', marginTop: 10, backgroundColor: colors.sage, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, maxWidth: '100%' },
  gpsText: { fontSize: 11, color: colors.primary, flexShrink: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  action: { flexDirection: 'row', alignItems: 'center', marginRight: 18 },
  actionText: { marginLeft: 6, fontSize: 13, color: colors.text },
  counter: { position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
  counterText: { color: '#fff', fontSize: 11, marginLeft: 4, fontWeight: '600' },
  dots: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.6)', marginHorizontal: 3 },
  dotActive: { backgroundColor: '#fff', width: 18 },
});
