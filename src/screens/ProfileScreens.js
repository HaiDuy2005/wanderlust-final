import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, ScrollView, Image, FlatList, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius } from '../theme';
import { useAuth } from '../context/AuthContext';
import { getPostsByUser, getUserStats } from '../db/postRepo';
import { imageSource } from '../assets';
import { Avatar, Button, EmptyState, Field, Loading } from '../components/UI';
import { pickProfileImage, compressImage } from '../utils/media';
import { formatDate } from '../utils/format';
import { notify } from '../utils/notify';

const coverSource = (uri) => uri ? { uri } : require('../../assets/images/da-lat-mist.jpg');

export function ProfileScreen({ navigation }) {
  const { user, version, logout, incomingFriendRequests } = useAuth();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState('posts');
  const [posts, setPosts] = useState(null);
  const [stats, setStats] = useState({ posts: 0, places: 0 });

  useFocusEffect(
    useCallback(() => {
      (async () => {
        setPosts(await getPostsByUser(user.id, user.id));
        setStats(await getUserStats(user.id));
      })();
    }, [user.id, version])
  );

  const confirmLogout = () =>
    Alert.alert('Đăng xuất', 'Bạn muốn đăng xuất khỏi Wanderlust?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: logout },
    ]);

  const cell = (width - 4) / 3;

  const Header = (
    <View>
      <View style={s.cover}>
        <Image source={coverSource(user.cover)} style={s.coverImage} />
        <View style={s.coverShade} />
        <TouchableOpacity style={s.logoutBtn} onPress={confirmLogout}>
          <Ionicons name="log-out-outline" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
      <View style={s.info}>
        <View style={s.avatarRing}>
          <Avatar name={user.name} uri={user.avatar} size={84} />
        </View>
        <Text style={s.name}>{user.name}</Text>
        {user.city ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            <Ionicons name="location-outline" size={13} color={colors.textMuted} />
            <Text style={s.muted}> {user.city}</Text>
          </View>
        ) : null}
        <Text style={s.bio}>{user.bio || 'Hãy thêm vài dòng giới thiệu về bản thân.'}</Text>

        <View style={s.stats}>
          <Stat n={stats.posts} label="Bài viết" />
          <View style={s.divider} />
          <Stat n={stats.places} label="Điểm đến" />
        </View>

        <View style={{ flexDirection: 'row', width: '100%' }}>
          <Button title="Chỉnh sửa trang cá nhân" variant="outline" onPress={() => navigation.navigate('EditProfile')} style={{ flex: 1, marginRight: 8 }} />
          <Button title="Bản đồ" icon="map-outline" variant="soft" onPress={() => navigation.navigate('Map', { userId: user.id })} />
        </View>
        <Button
          title="Bạn bè"
          icon="people-outline"
          variant="soft"
          badge={incomingFriendRequests}
          accessibilityLabel={incomingFriendRequests ? `Bạn bè, ${incomingFriendRequests} lời mời đang chờ` : 'Bạn bè'}
          onPress={() => navigation.navigate('Friends')}
          style={s.friendsBtn}
        />
      </View>

      <View style={s.tabs}>
        {[
          ['posts', 'Bài viết', 'grid-outline'],
          ['journey', 'Hành trình', 'time-outline'],
        ].map(([key, label, icon]) => (
          <TouchableOpacity key={key} style={[s.tab, tab === key && s.tabActive]} onPress={() => setTab(key)}>
            <Ionicons name={icon} size={18} color={tab === key ? colors.primary : colors.textMuted} />
            <Text style={[s.tabText, tab === key && { color: colors.primary, fontWeight: '700' }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  if (!posts) return <Loading />;

  const empty = (
    <EmptyState
      icon="camera-outline"
      title="Chưa có bài viết nào"
      text="Hãy ghi lại chuyến đi đầu tiên của bạn."
      action={<Button title="Tạo bài viết" onPress={() => navigation.navigate('Tạo bài')} />}
    />
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {tab === 'posts' ? (
        <FlatList
          key="grid"
          data={posts}
          numColumns={3}
          keyExtractor={(p) => String(p.id)}
          ListHeaderComponent={Header}
          ListEmptyComponent={empty}
          columnWrapperStyle={{ gap: 2 }}
          ItemSeparatorComponent={() => <View style={{ height: 2 }} />}
          renderItem={({ item }) => (
            <TouchableOpacity activeOpacity={0.9} onPress={() => navigation.navigate('PostDetail', { id: item.id })}>
              <Image source={imageSource(item.images[0])} style={{ width: cell, height: cell }} />
              {item.images.length > 1 && <Ionicons name="copy" size={14} color="#fff" style={s.multi} />}
            </TouchableOpacity>
          )}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
      ) : (
        <FlatList
          key="timeline"
          data={posts}
          keyExtractor={(p) => String(p.id)}
          ListHeaderComponent={Header}
          ListEmptyComponent={empty}
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <TouchableOpacity activeOpacity={0.9} style={s.tlRow} onPress={() => navigation.navigate('PostDetail', { id: item.id })}>
              <View style={s.tlLeft}>
                <View style={s.tlDot} />
                {index < posts.length - 1 && <View style={s.tlLine} />}
              </View>
              <View style={s.tlCard}>
                <Text style={s.tlDate}>{formatDate(item.travel_date)}</Text>
                <Image source={imageSource(item.images[0])} style={s.tlImg} />
                <Text style={s.tlDest}>{item.destination.toUpperCase()}</Text>
                <Text style={s.tlTitle}>{item.title}</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function Stat({ n, label }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={{ fontSize: 22, fontWeight: '700', fontFamily: fonts.serif, color: colors.text }}>{n}</Text>
      <Text style={s.muted}>{label}</Text>
    </View>
  );
}

export function EditProfileScreen({ navigation }) {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio || '');
  const [city, setCity] = useState(user.city || '');
  const [avatar, setAvatar] = useState(user.avatar);
  const [cover, setCover] = useState(user.cover);
  const [nameError, setNameError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const busy = saving || picking;

  usePreventRemove(saving, () => {});

  const changeImage = async (setImage) => {
    setPicking(true);
    try {
      const asset = await pickProfileImage();
      if (asset) setImage((await compressImage(asset)).uri);
    } catch {
      notify('Không chọn được ảnh. Vui lòng thử lại.');
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    setSaveError('');
    if (name.trim().length < 2) return setNameError('Tên hiển thị cần ít nhất 2 ký tự.');
    setSaving(true);
    try {
      await updateProfile({ name, bio, city, avatar, cover });
      notify('Đã lưu thay đổi');
      setSaved(true);
    } catch (error) {
      setSaveError(error?.code === 'PROFILE_COVER_NOT_CONFIGURED'
        ? 'Supabase chưa được thiết lập để lưu ảnh bìa. Cần bổ sung cột cover_url trong bảng profiles.'
        : 'Không lưu được hồ sơ. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (saved && !saving) navigation.goBack();
  }, [saved, saving, navigation]);

  return (
    <KeyboardAvoidingView style={s.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đổi ảnh bìa" disabled={busy} onPress={() => changeImage(setCover)} activeOpacity={0.8} style={s.coverPreview}>
          <Image source={coverSource(cover)} style={s.coverImage} />
          <View style={s.coverShade} />
          <Text style={s.coverLabel}>Đổi ảnh bìa</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện" disabled={busy} onPress={() => changeImage(setAvatar)} activeOpacity={0.8} style={s.avatarPicker}>
          <View>
            <Avatar name={name || user.name} uri={avatar} size={96} />
            <View style={s.camera}>
              <Ionicons name="camera" size={16} color="#fff" />
            </View>
          </View>
          <Text style={[s.muted, { marginTop: 8 }]}>Đổi ảnh đại diện</Text>
        </TouchableOpacity>
        <Field label="Tên hiển thị" value={name} onChangeText={(value) => { setName(value); setNameError(''); }} error={nameError} editable={!busy} />
        <Field label="Tiểu sử" value={bio} onChangeText={setBio} multiline placeholder="Vài dòng về bạn..." maxLength={160} editable={!busy} />
        <Field label="Thành phố hiện tại" value={city} onChangeText={setCity} editable={!busy} placeholder="Ví dụ: Đà Nẵng" />
        {saveError ? <Text accessibilityRole="alert" style={s.saveError}>{saveError}</Text> : null}
        <View style={s.editActions}>
          <Button title="Hủy" variant="outline" onPress={() => navigation.goBack()} disabled={busy} style={s.editAction} />
          <Button title="Lưu" onPress={save} loading={saving} disabled={picking} style={s.editAction} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  cover: { height: 150, backgroundColor: colors.primary },
  coverImage: { width: '100%', height: '100%' },
  coverPreview: { height: 150, borderRadius: radius.lg, overflow: 'hidden', marginBottom: 16 },
  coverLabel: { position: 'absolute', bottom: 12, right: 12, color: '#fff', fontWeight: '700' },
  avatarPicker: { alignSelf: 'center', alignItems: 'center', marginBottom: 24 },
  editActions: { flexDirection: 'row', gap: 8 },
  editAction: { flex: 1 },
  saveError: { color: colors.error, marginBottom: 12 },
  coverShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(27,67,50,0.35)' },
  logoutBtn: { position: 'absolute', top: 12, right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  info: { alignItems: 'center', paddingHorizontal: 20, marginTop: -42 },
  avatarRing: { padding: 4, backgroundColor: colors.bg, borderRadius: 50 },
  name: { fontSize: 24, fontFamily: fonts.serif, fontWeight: '700', color: colors.text, marginTop: 8 },
  muted: { fontSize: 12, color: colors.textMuted },
  bio: { fontSize: 14, color: colors.text, textAlign: 'center', lineHeight: 21, marginTop: 8 },
  friendsBtn: { width: '100%', marginTop: 8 },
  stats: { flexDirection: 'row', width: '70%', marginVertical: 18 },
  divider: { width: 1, backgroundColor: colors.border },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, marginTop: 20, marginBottom: 2 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { marginLeft: 6, fontSize: 14, color: colors.textMuted },
  multi: { position: 'absolute', top: 6, right: 6 },
  tlRow: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 16 },
  tlLeft: { width: 24, alignItems: 'center' },
  tlDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary, marginTop: 4 },
  tlLine: { flex: 1, width: 2, backgroundColor: colors.sage, marginTop: 4 },
  tlCard: { flex: 1, marginLeft: 10, paddingBottom: 8 },
  tlDate: { fontSize: 12, color: colors.textMuted, marginBottom: 6, fontWeight: '600' },
  tlImg: { width: '100%', height: 170, borderRadius: radius.lg, backgroundColor: colors.sage },
  tlDest: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, color: colors.accent, marginTop: 8 },
  tlTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 2 },
  camera: { position: 'absolute', right: 0, bottom: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
});
