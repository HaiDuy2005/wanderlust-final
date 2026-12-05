import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { acceptFriendRequest, getFriendship, removeFriendship, sendFriendRequest } from '../sync/friends';
import { colors, radius } from '../theme';
import { notify } from '../utils/notify';
import { Button } from './UI';

export default function ProfileFriendship({ personId, name }) {
  const { user, version, incomingFriendRequestIds, refreshIncomingFriendRequests, syncNow } = useAuth();
  const userId = user.remote_id;
  const [friendship, setFriendship] = useState(undefined);
  const [failed, setFailed] = useState(false);
  const [action, setAction] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const operation = useRef(false);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    if (!userId || userId === personId || operation.current) return;
    const check = ++request.current;
    setFailed(false);
    try {
      const current = await getFriendship(userId, personId);
      if (check !== request.current) return;
      setFriendship(current);
      if (current?.status !== 'accepted') setMenuOpen(false);
    } catch {
      if (check === request.current) setFailed(true);
    }
  }, [personId, userId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      return () => { request.current += 1; };
    }, [refresh, version, incomingFriendRequestIds])
  );

  const change = async (nextAction) => {
    if (operation.current) return;
    operation.current = true;
    request.current += 1;
    setAction(nextAction);
    setMenuOpen(false);
    let needsRefresh = false;
    try {
      if (nextAction === 'send') {
        setFriendship(await sendFriendRequest(userId, personId));
      } else if (nextAction === 'accept') {
        setFriendship(await acceptFriendRequest(friendship));
      } else {
        await removeFriendship(friendship);
        setFriendship(null);
      }
      if (friendship?.status === 'pending' && friendship.requester_id !== userId) refreshIncomingFriendRequests();
      if (nextAction === 'accept' || (nextAction === 'remove' && friendship.status === 'accepted')) syncNow();
    } catch (error) {
      needsRefresh = error?.status === 409;
      notify(needsRefresh ? 'Trạng thái kết bạn đã thay đổi.' : 'Không thực hiện được. Vui lòng thử lại.');
    } finally {
      operation.current = false;
      setAction(null);
      if (needsRefresh) refresh();
    }
  };

  const confirmUnfriend = () => {
    setMenuOpen(false);
    Alert.alert('Hủy kết bạn', `Bạn muốn hủy kết bạn với ${name}?`, [
      { text: 'Giữ bạn bè', style: 'cancel' },
      { text: 'Hủy kết bạn', style: 'destructive', onPress: () => change('remove') },
    ]);
  };

  if (!userId || userId === personId) return null;

  return (
    <View style={s.container}>
      {friendship === undefined && (failed ? (
        <Button title="Tải lại trạng thái kết bạn" variant="outline" onPress={refresh} />
      ) : <ActivityIndicator accessibilityLabel="Đang tải trạng thái kết bạn" color={colors.primary} />)}
      {friendship === null && (
        <Button title="Thêm bạn bè" icon="person-add-outline" loading={action === 'send'} onPress={() => change('send')} />
      )}
      {friendship?.status === 'pending' && (friendship.requester_id === userId ? (
        <Button title="Đã gửi lời mời · Hủy" variant="outline" loading={action === 'remove'} onPress={() => change('remove')} />
      ) : (
        <View style={s.actions}>
          <Button title="Chấp nhận" style={s.action} loading={action === 'accept'} disabled={!!action} onPress={() => change('accept')} />
          <Button title="Từ chối" style={s.action} variant="outline" loading={action === 'remove'} disabled={!!action} onPress={() => change('remove')} />
        </View>
      ))}
      {friendship?.status === 'accepted' && (
        <>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: menuOpen, disabled: !!action }}
            style={s.friendButton}
            disabled={!!action}
            onPress={() => setMenuOpen((open) => !open)}
          >
            {action === 'remove' ? <ActivityIndicator color={colors.primary} /> : (
              <>
                <Ionicons name="people-outline" size={18} color={colors.primary} />
                <Text style={s.friendLabel}>Bạn bè</Text>
                <Ionicons name={menuOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
              </>
            )}
          </TouchableOpacity>
          {menuOpen ? (
            <TouchableOpacity accessibilityRole="button" style={s.removeButton} onPress={confirmUnfriend}>
              <Ionicons name="person-remove-outline" size={18} color={colors.error} />
              <Text style={s.removeLabel}>Hủy kết bạn</Text>
            </TouchableOpacity>
          ) : null}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { width: '100%' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
  friendButton: { minHeight: 48, borderRadius: radius.md, backgroundColor: colors.sage, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  friendLabel: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  removeButton: { minHeight: 44, marginTop: 6, paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8 },
  removeLabel: { color: colors.error, fontSize: 14, fontWeight: '600' },
});
