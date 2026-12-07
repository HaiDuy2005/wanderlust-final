import React, { useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Alert, TextInput, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius } from '../theme';
import { useAuth } from '../context/AuthContext';
import { getPostById, getComments, addComment, setCommentLiked, setSaved, setLiked } from '../db/postRepo';
import { removePost, pushLike } from '../sync/sync';
import { ImageCarousel } from '../components/PostCard';
import MapPreview from '../components/MapPreview';
import { Avatar, StarRating, Loading, EmptyState, Button } from '../components/UI';
import { formatDate, formatCoord, timeAgo } from '../utils/format';
import { notify } from '../utils/notify';

export default function PostDetailScreen({ route, navigation }) {
  const { id, focusComments } = route.params;
  const { user, bump, syncNow, version } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [missing, setMissing] = useState(false);
  const sendingRef = useRef(false);
  const changingLikes = useRef(new Set());
  const inputRef = useRef(null);
  const scrollRef = useRef(null);
  const commentsY = useRef(0);

  const load = useCallback(async () => {
    const p = await getPostById(id, user.id);
    if (!p) return setMissing(true);
    setPost(p);
    setComments(await getComments(id, user.id));
  }, [id, user.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, version])
  );

  const toggleSave = async () => {
    const next = !post.is_saved;
    setPost({ ...post, is_saved: next });
    await setSaved(user.id, post.id, next);
    notify(next ? 'Đã lưu bài viết' : 'Đã bỏ lưu bài viết');
    bump();
  };

  const toggleLike = async () => {
    const next = !post.is_liked;
    setPost({ ...post, is_liked: next, like_count: post.like_count + (next ? 1 : -1) });
    await setLiked(user.id, post.id, next);
    pushLike(post.id, next, user.id);
  };

  const send = async () => {
    const t = text.trim();
    if (!t || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      await addComment(post.id, user.id, t, replyTo?.id);
      setText('');
      setReplyTo(null);
      syncNow();
      setComments(await getComments(post.id, user.id));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch {
      notify('Không cập nhật được bình luận. Vui lòng thử lại.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const toggleCommentLike = async (comment) => {
    if (changingLikes.current.has(comment.id)) return;
    changingLikes.current.add(comment.id);
    const liked = !comment.is_liked;
    try {
      await setCommentLiked(user.id, comment.id, liked);
      setComments((current) => current.map((c) => (
        c.id === comment.id && !!c.is_liked !== liked
          ? { ...c, is_liked: liked, like_count: c.like_count + (liked ? 1 : -1) }
          : c
      )));
      syncNow();
    } catch {
      notify('Không cập nhật được lượt thả tim. Vui lòng thử lại.');
    } finally {
      changingLikes.current.delete(comment.id);
    }
  };

  const remove = () =>
    Alert.alert('Xóa bài viết', 'Bạn chắc chắn muốn xóa bài viết này?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await removePost(post);
            bump();
            notify('Đã xóa bài viết');
            navigation.goBack();
          } catch {
            notify('Không xóa được bài viết. Kiểm tra Internet và thử lại.');
          }
        },
      },
    ]);

  if (missing) {
    return (
      <SafeAreaView style={s.safe}>
        <EmptyState icon="alert-circle-outline" title="Không tìm thấy bài viết" text="Bài viết có thể đã bị xóa." action={<Button title="Quay lại" onPress={() => navigation.goBack()} />} />
      </SafeAreaView>
    );
  }
  if (!post) return <Loading />;
  const canConnectWithAuthor = post.user_id !== user.id && !!post.author_remote_id;

  return (
    <KeyboardAvoidingView style={s.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        onLayout={() => focusComments && scrollRef.current?.scrollTo({ y: commentsY.current, animated: true })}
        contentContainerStyle={{ paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <ImageCarousel images={post.images} width={width} height={width * 1.1} />
          <View style={[s.topBar, { top: insets.top + 8 }]}>
            <TouchableOpacity style={s.round} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <View style={{ flexDirection: 'row' }}>
              <TouchableOpacity style={[s.round, { marginRight: 8 }]} onPress={toggleSave}>
                <Ionicons name={post.is_saved ? 'bookmark' : 'bookmark-outline'} size={21} color={post.is_saved ? colors.primary : colors.text} />
              </TouchableOpacity>
              {post.user_id === user.id && (
                <>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Chỉnh sửa bài viết"
                    style={[s.round, { marginRight: 8 }]}
                    onPress={() => navigation.navigate('EditPost', { id: post.id })}
                  >
                    <Ionicons name="create-outline" size={20} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity style={s.round} onPress={remove}>
                    <Ionicons name="trash-outline" size={20} color={colors.error} />
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>

        <View style={s.body}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
            <Avatar name={post.author_name} uri={post.author_avatar} size={44} />
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={s.author}>{post.author_name}</Text>
              <Text style={s.muted}>{timeAgo(post.created_at)}</Text>
            </View>
            {canConnectWithAuthor ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Mở tùy chọn kết bạn với ${post.author_name}`}
                style={s.connect}
                onPress={() => navigation.navigate('Friends', { personId: post.author_remote_id })}
              >
                <Ionicons name="person-add-outline" size={21} color={colors.primary} />
              </TouchableOpacity>
            ) : null}
          </View>

          <Text style={s.tag}>{post.destination.toUpperCase()}</Text>
          <Text style={s.title}>{post.title}</Text>

          <View style={s.metaRow}>
            <StarRating value={post.rating} size={18} />
            <Text style={[s.muted, { marginLeft: 8 }]}>{post.rating}/5</Text>
          </View>

          <Text style={s.content}>{post.content}</Text>

          <View style={s.infoCard}>
            <InfoRow icon="calendar-outline" label="Ngày đi" value={formatDate(post.travel_date)} />
            <InfoRow icon="location-outline" label="Địa điểm" value={post.address || post.destination} />
            <InfoRow icon="navigate-outline" label="Vĩ độ" value={formatCoord(post.latitude, 'lat')} />
            <InfoRow icon="compass-outline" label="Kinh độ" value={formatCoord(post.longitude, 'lng')} last />
          </View>

          <MapPreview latitude={post.latitude} longitude={post.longitude} title={post.destination} height={170} />

          <View style={s.actions}>
            <Button
              title={post.is_saved ? 'Đã lưu' : 'Lưu bài viết'}
              icon={post.is_saved ? 'bookmark' : 'bookmark-outline'}
              variant={post.is_saved ? 'soft' : 'primary'}
              onPress={toggleSave}
              style={{ flex: 1 }}
            />
            <TouchableOpacity style={s.likeBtn} onPress={toggleLike}>
              <Ionicons name={post.is_liked ? 'heart' : 'heart-outline'} size={24} color={post.is_liked ? colors.error : colors.text} />
              <Text style={{ marginLeft: 6, fontWeight: '600', color: colors.text }}>{post.like_count}</Text>
            </TouchableOpacity>
          </View>

          <View onLayout={(e) => (commentsY.current = e.nativeEvent.layout.y)}>
            <Text style={s.section}>Bình luận ({comments.length})</Text>
            {comments.length === 0 ? (
              <Text style={s.muted}>Chưa có bình luận nào. Hãy là người đầu tiên!</Text>
            ) : (
              comments.map((c) => (
                <View key={c.id} style={s.comment}>
                  <Avatar name={c.author_name} uri={c.author_avatar} size={34} />
                  <View style={s.commentBody}>
                    <View style={s.bubble}>
                      <Text style={s.commentAuthor}>
                        {c.author_name} <Text style={s.muted}>· {timeAgo(c.created_at)}</Text>
                      </Text>
                      <Text style={s.commentText}>
                        {c.reply_to_name ? <Text style={s.mention}>@{c.reply_to_name}{' '}</Text> : null}
                        {c.content}
                      </Text>
                    </View>
                    <View style={s.commentActions}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={c.is_liked ? 'Bỏ thả tim bình luận' : 'Thả tim bình luận'}
                        accessibilityState={{ selected: !!c.is_liked }}
                        onPress={() => toggleCommentLike(c)}
                        style={s.commentAction}
                      >
                        <Ionicons name={c.is_liked ? 'heart' : 'heart-outline'} size={17} color={c.is_liked ? colors.error : colors.textMuted} />
                        {c.like_count > 0 ? <Text style={s.muted}>{c.like_count}</Text> : null}
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Trả lời ${c.author_name}`}
                        disabled={sending}
                        style={s.commentAction}
                        onPress={() => {
                          setReplyTo({ id: c.id, name: c.author_name });
                          inputRef.current?.focus();
                        }}
                      >
                        <Text style={s.replyLabel}>Trả lời</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>

      <View style={[s.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {replyTo ? (
          <View style={s.replyBanner}>
            <Text style={s.replyTarget} numberOfLines={1}>Đang trả lời <Text style={s.mention}>@{replyTo.name}</Text></Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Hủy trả lời" disabled={sending} onPress={() => setReplyTo(null)} style={s.cancelReply}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        ) : null}
        <View style={s.composerRow}>
          <TextInput ref={inputRef} value={text} onChangeText={setText} editable={!sending} placeholder={replyTo ? 'Viết câu trả lời...' : 'Viết bình luận...'} placeholderTextColor={colors.textMuted} style={s.commentInput} returnKeyType="send" onSubmitEditing={send} />
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={replyTo ? 'Gửi câu trả lời' : 'Gửi bình luận'} onPress={send} disabled={sending || !text.trim()} style={[s.send, (sending || !text.trim()) && { opacity: 0.4 }]}>
            <Ionicons name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function InfoRow({ icon, label, value, last }) {
  return (
    <View style={[s.infoRow, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  body: { padding: 20, backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -20 },
  author: { fontSize: 15, fontWeight: '700', color: colors.text },
  connect: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sage, marginLeft: 8 },
  muted: { fontSize: 12, color: colors.textMuted },
  tag: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, color: colors.accent },
  title: { fontSize: 26, lineHeight: 34, fontFamily: fonts.serif, fontWeight: '700', color: colors.text, marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 12 },
  content: { fontSize: 16, lineHeight: 26, color: colors.text, marginBottom: 20 },
  infoCard: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  infoLabel: { width: 70, marginLeft: 10, fontSize: 13, color: colors.textMuted },
  infoValue: { flex: 1, fontSize: 14, color: colors.text, fontWeight: '500', textAlign: 'right' },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 16, marginBottom: 8 },
  likeBtn: { flexDirection: 'row', alignItems: 'center', marginLeft: 12, minHeight: 48, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  section: { fontSize: 19, fontFamily: fonts.serif, fontWeight: '700', color: colors.text, marginTop: 20, marginBottom: 12 },
  comment: { flexDirection: 'row', marginBottom: 12 },
  commentBody: { flex: 1, marginLeft: 10 },
  bubble: { backgroundColor: colors.surface, padding: 10, borderRadius: radius.md },
  commentAuthor: { fontWeight: '700', fontSize: 13, color: colors.text },
  commentText: { fontSize: 14, color: colors.text, marginTop: 2, lineHeight: 20 },
  commentActions: { flexDirection: 'row', gap: 14, paddingLeft: 8 },
  commentAction: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 },
  replyLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  mention: { fontWeight: '700', color: colors.primary },
  composer: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  composerRow: { flexDirection: 'row', alignItems: 'center' },
  replyBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  replyTarget: { flex: 1, color: colors.textMuted, fontSize: 13, paddingLeft: 8 },
  cancelReply: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  commentInput: { flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: colors.bg, paddingHorizontal: 16, color: colors.text, fontSize: 14 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
});
