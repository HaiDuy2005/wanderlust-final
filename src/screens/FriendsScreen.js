import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, SectionList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, EmptyState, Field } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import {
  acceptFriendRequest, findFriendProfile, listFriendships,
  removeFriendship, searchFriendProfiles, sendFriendRequest,
} from '../sync/friends';
import { colors, fonts, radius } from '../theme';
import { notify } from '../utils/notify';

function groupFriendships(friendships, userId) {
  const incoming = [];
  const outgoing = [];
  const friends = [];
  const byPerson = new Map();

  for (const friendship of friendships) {
    const sent = friendship.requester_id === userId;
    const person = sent ? friendship.recipient : friendship.requester;
    if (!person) continue;
    byPerson.set(person.id, friendship);
    if (friendship.status === 'accepted') friends.push(person);
    else if (sent) outgoing.push(person);
    else incoming.push(person);
  }

  return {
    byPerson,
    sections: [
      { title: 'Lời mời đã nhận', data: incoming },
      { title: 'Lời mời đã gửi', data: outgoing },
      { title: 'Bạn bè', data: friends },
    ].filter(({ data }) => data.length > 0),
  };
}

export default function FriendsScreen({ navigation, route }) {
  const { user, syncNow, incomingFriendRequestIds, refreshIncomingFriendRequests } = useAuth();
  const userId = user.remote_id;
  const personId = route.params?.personId;
  const [query, setQuery] = useState('');
  const [friendships, setFriendships] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [discovery, setDiscovery] = useState(null);
  const [searchVersion, setSearchVersion] = useState(0);
  const [actingOn, setActingOn] = useState(null);
  const busy = useRef(false);
  const name = query.trim();
  const discoveryKey = name || personId ? JSON.stringify([name, personId, searchVersion]) : null;

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    setLoadError('');
    try {
      setFriendships(await listFriendships(userId));
      setLoaded(true);
    } catch {
      setLoadError('Không tải được danh sách bạn bè. Vui lòng thử lại.');
    } finally {
      busy.current = false;
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => subscription.remove();
    }, [refresh])
  );

  useEffect(() => {
    if (navigation.isFocused()) refresh();
  }, [incomingFriendRequestIds, navigation, refresh]);

  useEffect(() => {
    if (!discoveryKey) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const people = name ? await searchFriendProfiles(name) : await findFriendProfile(personId);
        if (active) setDiscovery({ key: discoveryKey, people });
      } catch {
        if (active) setDiscovery({ key: discoveryKey, error: 'Không tải được kết quả. Vui lòng thử lại.' });
      }
    }, name ? 300 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [discoveryKey, name, personId]);

  const reload = () => {
    refresh();
    refreshIncomingFriendRequests();
    setSearchVersion((value) => value + 1);
  };

  const change = async (person, friendship, action) => {
    if (busy.current) return;
    busy.current = true;
    setActingOn(person.id);
    let needsRefresh = false;
    try {
      if (action === 'remove') {
        await removeFriendship(friendship);
        setFriendships((current) => current.filter(({ id }) => id !== friendship.id));
      } else if (action === 'accept') {
        const saved = await acceptFriendRequest(friendship);
        setFriendships((current) => current.map((entry) => entry.id === saved.id ? saved : entry));
      } else {
        const saved = await sendFriendRequest(userId, person.id);
        setFriendships((current) => [saved, ...current]);
      }
      if (friendship?.status === 'pending' && friendship.requester_id !== userId) {
        refreshIncomingFriendRequests();
      }
      if (action === 'accept' || (action === 'remove' && friendship.status === 'accepted')) syncNow();
    } catch (error) {
      needsRefresh = error?.status === 409;
      notify(needsRefresh ? 'Lời mời hoặc trạng thái bạn bè đã thay đổi.' : 'Không thực hiện được. Vui lòng thử lại.');
    } finally {
      busy.current = false;
      setActingOn(null);
      if (needsRefresh) {
        refresh();
        refreshIncomingFriendRequests();
      }
    }
  };

  const { sections, byPerson } = groupFriendships(friendships, userId);
  const result = discoveryKey && discovery?.key === discoveryKey ? discovery : null;
  const visibleSections = discoveryKey
    ? [{ title: name ? 'Kết quả tìm kiếm' : 'Tác giả bài viết', data: result?.people || [] }].filter(({ data }) => data.length > 0)
    : sections;
  const actionsDisabled = !loaded || !!loadError || refreshing || !!actingOn;

  const renderPerson = ({ item: person }) => {
    const friendship = byPerson.get(person.id);
    return (
      <FriendRow
        person={person}
        friendship={friendship}
        userId={userId}
        disabled={actionsDisabled}
        loading={actingOn === person.id}
        onAction={(action) => change(person, friendship, action)}
        onOpenProfile={friendship?.status === 'accepted' ? () => navigation.navigate('FriendProfile', { personId: person.id }) : undefined}
      />
    );
  };

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <SectionList
        sections={visibleSections}
        renderItem={renderPerson}
        keyExtractor={(person) => person.id}
        renderSectionHeader={({ section }) => <Text style={s.section}>{section.title}</Text>}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        refreshing={refreshing}
        onRefresh={reload}
        ListHeaderComponent={
          <View>
            <Field label="Tìm người dùng" placeholder="Nhập tên hiển thị" value={query} onChangeText={setQuery} maxLength={120} />
            {discoveryKey ? (
              <Button
                title="Về danh sách bạn bè"
                variant="outline"
                style={s.back}
                onPress={() => {
                  setQuery('');
                  if (personId) navigation.setParams({ personId: undefined });
                }}
              />
            ) : null}
            {loadError ? (
              <View style={s.feedback}>
                <Text accessibilityRole="alert" style={s.muted}>{loadError}</Text>
                <Button title="Thử lại" variant="outline" onPress={reload} />
              </View>
            ) : null}
            {result?.error ? (
              <View style={s.feedback}>
                <Text accessibilityRole="alert" style={s.muted}>{result.error}</Text>
                <Button title="Tìm lại" variant="outline" onPress={() => setSearchVersion((value) => value + 1)} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <FriendsEmpty {...{ discoveryKey, result, loaded, loadError }} />
        }
      />
    </SafeAreaView>
  );
}

function FriendsEmpty({ discoveryKey, result, loaded, loadError }) {
  if (discoveryKey) {
    if (!result) return <ActivityIndicator style={s.feedback} color={colors.primary} />;
    if (result.error) return null;
    return <EmptyState icon="search-outline" title="Không tìm thấy người dùng" />;
  }
  if (loadError) return null;
  if (!loaded) return <ActivityIndicator style={s.feedback} color={colors.primary} />;
  return <EmptyState icon="people-outline" title="Chưa có bạn bè hoặc lời mời" text="Tìm người dùng theo tên để gửi lời mời kết bạn." />;
}

function FriendRow({ person, friendship, userId, disabled, loading, onAction, onOpenProfile }) {
  const accepted = friendship?.status === 'accepted';
  const incoming = friendship && !accepted && friendship.requester_id !== userId;
  const outgoing = friendship && !accepted && !incoming;
  const remove = () => {
    if (!accepted) return onAction('remove');
    Alert.alert('Hủy kết bạn', `Bạn muốn hủy kết bạn với ${person.name}?`, [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Hủy kết bạn', style: 'destructive', onPress: () => onAction('remove') },
    ]);
  };

  return (
    <View style={s.card}>
      <TouchableOpacity
        style={s.person}
        disabled={!onOpenProfile}
        accessibilityRole={onOpenProfile ? 'button' : undefined}
        accessibilityLabel={onOpenProfile ? `Xem trang cá nhân của ${person.name}` : undefined}
        onPress={onOpenProfile}
      >
        <Avatar name={person.name} uri={person.avatar_url} size={46} />
        <View style={s.identity}>
          <Text style={s.name}>{person.name}</Text>
          {person.city ? <Text style={s.muted}>{person.city}</Text> : null}
        </View>
        {onOpenProfile ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
      </TouchableOpacity>
      <View style={s.actions}>
        {loading ? <ActivityIndicator style={s.progress} color={colors.primary} /> : null}
        {!friendship ? <Button title="Kết bạn" onPress={() => onAction('send')} disabled={disabled} /> : null}
        {incoming ? <Button title="Chấp nhận" onPress={() => onAction('accept')} disabled={disabled} /> : null}
        {accepted ? <Text style={s.status}>Bạn bè</Text> : null}
        {outgoing ? <Text style={s.status}>Đã gửi lời mời</Text> : null}
        {friendship ? (
          <Button
            title={accepted ? 'Hủy kết bạn' : incoming ? 'Từ chối' : 'Hủy lời mời'}
            variant="outline"
            onPress={remove}
            disabled={disabled}
          />
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, flexGrow: 1 },
  section: { marginTop: 16, marginBottom: 10, fontSize: 19, fontFamily: fonts.serif, fontWeight: '700', color: colors.text },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: 12, marginBottom: 8, gap: 10 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  identity: { flex: 1 },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { color: colors.textMuted, fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  status: { fontSize: 13, fontWeight: '600', color: colors.primary, marginRight: 4 },
  progress: { marginRight: 4 },
  back: { alignSelf: 'flex-start' },
  feedback: { gap: 10, alignItems: 'center', marginVertical: 12 },
});
