import { ApiError, rest } from './supabase';

const PROFILE_COLUMNS = 'id,name,city,avatar_url';
const FRIENDSHIP_COLUMNS = [
  'id', 'requester_id', 'status',
  `requester:profiles!friendships_requester_id_fkey(${PROFILE_COLUMNS})`,
  `recipient:profiles!friendships_recipient_id_fkey(${PROFILE_COLUMNS})`,
].join(',');

export async function listIncomingFriendRequestIds(userId) {
  const pageSize = 100;
  const path = `friendships?recipient_id=eq.${encodeURIComponent(userId)}&status=eq.pending&select=id&order=id.asc&limit=${pageSize}`;
  const ids = [];
  let after = '';
  while (true) {
    const page = await rest(path + after);
    for (const { id } of page) ids.push(id);
    if (page.length < pageSize) return ids;
    after = `&id=gt.${encodeURIComponent(page[page.length - 1].id)}`;
  }
}

export async function listFriendships(userId) {
  const id = encodeURIComponent(userId);
  const path = `friendships?select=${FRIENDSHIP_COLUMNS}&or=(requester_id.eq.${id},recipient_id.eq.${id})&order=created_at.desc,id.desc`;
  const size = 100;
  const friendships = [];
  for (let offset = 0; ; offset += size) {
    const page = await rest(`${path}&limit=${size}&offset=${offset}`);
    friendships.push(...page);
    if (page.length < size) return friendships;
  }
}

export function searchFriendProfiles(name) {
  return rest('rpc/search_friend_profiles', { method: 'POST', body: { search_name: name } });
}

export function findFriendProfile(id) {
  return rest(`profiles?id=eq.${encodeURIComponent(id)}&select=${PROFILE_COLUMNS}`);
}

function changedRow(rows) {
  if (!rows?.[0]) throw new ApiError('Quan hệ kết bạn đã thay đổi.', 409);
  return rows[0];
}

export async function sendFriendRequest(requesterId, recipientId) {
  const rows = await rest(`friendships?select=${FRIENDSHIP_COLUMNS}`, {
    method: 'POST',
    prefer: 'return=representation',
    body: { requester_id: requesterId, recipient_id: recipientId },
  });
  return changedRow(rows);
}

export async function acceptFriendRequest(friendship) {
  const id = encodeURIComponent(friendship.id);
  const rows = await rest(`friendships?id=eq.${id}&status=eq.pending&select=${FRIENDSHIP_COLUMNS}`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { status: 'accepted' },
  });
  return changedRow(rows);
}

export async function removeFriendship(friendship) {
  const id = encodeURIComponent(friendship.id);
  const status = encodeURIComponent(friendship.status);
  const rows = await rest(`friendships?id=eq.${id}&status=eq.${status}&select=id`, {
    method: 'DELETE',
    prefer: 'return=representation',
  });
  changedRow(rows);
}
