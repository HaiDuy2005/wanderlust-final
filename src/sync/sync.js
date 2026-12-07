// Đồng bộ giữa SQLite (trên máy) và Supabase (máy chủ chung).
//  - pushPending: đẩy bài viết / bình luận tạo khi offline lên máy chủ
//  - pull: tải toàn bộ hồ sơ, bài viết, bình luận, lượt thích về SQLite
import { getDb } from '../db/database';
import { getUserById, updateUser } from '../db/userRepo';
import { deletePost, updateOwnedPost } from '../db/postRepo';
import * as api from './supabase';
import { listFriendships } from './friends';

// Chạy tuần tự để không đẩy trùng một bài hai lần
let chain = Promise.resolve();
let busy = 0;
function serial(fn) {
  busy++;
  const p = chain.then(fn);
  chain = p.catch(() => {}).then(() => {
    busy--;
  });
  return p;
}
export const isSyncing = () => busy > 0;

// Supabase trả thời gian dạng 2026-12-04T02:50:00.123456+00:00 -> chuẩn hóa về ...123Z để JS đọc đúng
const iso = (t) => (t ? String(t).replace(/(\.\d{3})\d+/, '$1').replace('+00:00', 'Z') : t);

// ---------- Hồ sơ ----------
export async function ensureMyProfile(session, fallbackName) {
  let rows = await api.rest(`profiles?id=eq.${session.user_id}&select=*`);
  if (!rows || rows.length === 0) {
    rows = await api.rest('profiles', {
      method: 'POST',
      prefer: 'return=representation',
      body: { id: session.user_id, name: fallbackName || session.email.split('@')[0] },
    });
  }
  return { ...rows[0], email: session.email };
}

export async function upsertLocalUser(p) {
  const db = await getDb();
  const ex = await db.getFirstAsync('SELECT id FROM users WHERE remote_id = ?', [p.id]);
  if (ex) {
    await db.runAsync('UPDATE users SET name = ?, bio = ?, city = ?, avatar = ?, cover = ?, email = COALESCE(?, email) WHERE id = ?', [
      p.name,
      p.bio || '',
      p.city || '',
      p.avatar_url ?? null,
      p.cover_url ?? null,
      p.email ?? null,
      ex.id,
    ]);
    return ex.id;
  }
  const r = await db.runAsync('INSERT INTO users (remote_id, name, email, bio, city, avatar, cover, created_at) VALUES (?,?,?,?,?,?,?,?)', [
    p.id,
    p.name,
    p.email ?? null,
    p.bio || '',
    p.city || '',
    p.avatar_url ?? null,
    p.cover_url ?? null,
    iso(p.created_at) || new Date().toISOString(),
  ]);
  return r.lastInsertRowId;
}

async function profileImageUrl(uri) {
  if (!uri || /^https?:/.test(uri)) return uri || null;
  return api.uploadImage(uri);
}

export function saveMyProfile(user, { name, bio, city, avatar, cover }) {
  return serial(async () => {
    if (cover && !/^https?:/.test(cover)) {
      try {
        await api.rest('profiles?select=cover_url&limit=0');
      } catch (error) {
        if (error?.code === '42703') {
          throw new api.ApiError('Supabase chưa có cột profiles.cover_url.', error.status, 'PROFILE_COVER_NOT_CONFIGURED');
        }
        throw error;
      }
    }
    const avatarUrl = await profileImageUrl(avatar);
    const coverUrl = await profileImageUrl(cover);
    const body = { name: name.trim(), bio: bio.trim(), city: city.trim(), avatar_url: avatarUrl };
    if (coverUrl) body.cover_url = coverUrl;

    const rows = await api.rest(`profiles?id=eq.${user.remote_id}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body,
    });
    const profile = rows?.[0];
    if (!profile) throw new Error('Profile update returned no row');
    return updateUser(user.id, {
      name: profile.name,
      bio: profile.bio ?? '',
      city: profile.city ?? '',
      avatar: profile.avatar_url,
      cover: profile.cover_url,
    });
  });
}

// ---------- Đẩy dữ liệu offline lên máy chủ ----------
async function pushPendingInner(myLocalId) {
  const db = await getDb();
  const me = await db.getFirstAsync('SELECT remote_id FROM users WHERE id = ?', [myLocalId]);
  if (!me?.remote_id) return;

  const posts = await db.getAllAsync('SELECT * FROM posts WHERE remote_id IS NULL AND user_id = ? ORDER BY created_at ASC', [myLocalId]);
  for (const p of posts) {
    const imgs = await db.getAllAsync('SELECT id, uri FROM post_images WHERE post_id = ? ORDER BY position', [p.id]);
    const urls = [];
    for (const i of imgs) urls.push(/^https?:/.test(i.uri) ? i.uri : await api.uploadImage(i.uri));
    const rows = await api.rest('posts', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        user_id: me.remote_id,
        title: p.title,
        content: p.content,
        destination: p.destination,
        category: p.category,
        rating: p.rating,
        travel_date: p.travel_date,
        latitude: p.latitude,
        longitude: p.longitude,
        address: p.address,
        images: urls,
        created_at: p.created_at,
      },
    });
    await db.runAsync('UPDATE posts SET remote_id = ? WHERE id = ?', [rows[0].id, p.id]);
    for (let k = 0; k < imgs.length; k++) await db.runAsync('UPDATE post_images SET uri = ? WHERE id = ?', [urls[k], imgs[k].id]);
  }

  const comments = await db.getAllAsync(
    `SELECT c.*, p.remote_id AS post_remote FROM comments c JOIN posts p ON p.id = c.post_id
     WHERE c.remote_id IS NULL AND c.user_id = ? AND p.remote_id IS NOT NULL ORDER BY c.id`,
    [myLocalId]
  );
  for (const c of comments) {
    const parent = c.reply_to_id == null ? null : await db.getFirstAsync('SELECT remote_id FROM comments WHERE id = ?', [c.reply_to_id]);
    if (parent && !parent.remote_id) continue;

    let uploadId = c.upload_id;
    if (!uploadId) {
      const row = await db.getFirstAsync(`SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' ||
        hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6))) AS id`);
      uploadId = row.id;
      await db.runAsync('UPDATE comments SET upload_id = ? WHERE id = ?', [uploadId, c.id]);
    }
    const body = { id: uploadId, post_id: c.post_remote, user_id: me.remote_id, content: c.content, created_at: c.created_at };
    if (parent?.remote_id) body.reply_to_id = parent.remote_id;
    try {
      await api.rest('comments?on_conflict=id', { method: 'POST', prefer: 'resolution=ignore-duplicates', body });
    } catch (error) {
      // Giữ trả lời trong hàng chờ nếu máy chủ chưa có cột mới hoặc bình luận gốc vừa bị xóa.
      if (body.reply_to_id && ['PGRST204', '23503'].includes(error.code)) continue;
      throw error;
    }
    await db.runAsync('UPDATE comments SET remote_id = ?, upload_id = NULL WHERE id = ?', [uploadId, c.id]);
  }

  const pendingLikes = await db.getAllAsync(
    `SELECT l.comment_id, l.liked, c.remote_id FROM comment_likes l JOIN comments c ON c.id = l.comment_id
     WHERE l.user_id = ? AND l.pending = 1 AND c.remote_id IS NOT NULL`,
    [myLocalId]
  );
  for (const like of pendingLikes) {
    if (like.liked) {
      await api.rest('comment_likes?on_conflict=comment_id,user_id', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates',
        body: { comment_id: like.remote_id, user_id: me.remote_id },
      });
    } else {
      await api.rest(`comment_likes?comment_id=eq.${like.remote_id}&user_id=eq.${me.remote_id}`, { method: 'DELETE' });
    }
    // Một lần bấm mới hơn có thể đã đổi trạng thái khi mạng đang xử lý.
    await db.runAsync('UPDATE comment_likes SET pending = 0 WHERE comment_id = ? AND user_id = ? AND liked = ?', [like.comment_id, myLocalId, like.liked]);
  }
}

async function pullPages(path) {
  const rows = [];
  const size = 100;
  for (let offset = 0; ; offset += size) {
    const page = await api.rest(`${path}&limit=${size}&offset=${offset}`);
    rows.push(...page);
    if (page.length < size) return rows;
  }
}

// ---------- Kéo dữ liệu từ máy chủ về SQLite ----------
async function pullInner(myLocalId) {
  const me = await getUserById(myLocalId);
  const [profiles, posts, comments, likes, friendships, commentLikes] = await Promise.all([
    api.rest('profiles?select=*'),
    api.rest('posts?select=*&order=created_at.desc&limit=300'),
    pullPages('comments?select=*&order=created_at.asc,id.asc'),
    api.rest('likes?select=*&limit=10000'),
    // Giữ danh sách đã lưu nếu máy chủ kết bạn tạm thời không truy cập được.
    me?.remote_id ? listFriendships(me.remote_id, { acceptedOnly: true }).catch(() => null) : null,
    pullPages('comment_likes?select=comment_id,user_id&order=comment_id.asc,user_id.asc').catch(() => null),
  ]);
  const db = await getDb();

  await db.withTransactionAsync(async () => {
    const userMap = {};
    for (const p of profiles) userMap[p.id] = await upsertLocalUser(p);

    const postMap = {};
    for (const p of posts) {
      const uid = userMap[p.user_id];
      if (!uid) continue;
      const vals = [uid, p.title, p.content, p.destination, p.category || 'thiennhien', p.rating, p.travel_date, p.latitude, p.longitude, p.address, iso(p.created_at)];
      const ex = await db.getFirstAsync('SELECT id FROM posts WHERE remote_id = ?', [p.id]);
      let id;
      if (ex) {
        id = ex.id;
        await db.runAsync(
          'UPDATE posts SET user_id=?, title=?, content=?, destination=?, category=?, rating=?, travel_date=?, latitude=?, longitude=?, address=?, created_at=? WHERE id=?',
          [...vals, id]
        );
      } else {
        const r = await db.runAsync(
          'INSERT INTO posts (user_id, title, content, destination, category, rating, travel_date, latitude, longitude, address, created_at, remote_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
          [...vals, p.id]
        );
        id = r.lastInsertRowId;
      }
      await db.runAsync('DELETE FROM post_images WHERE post_id = ?', [id]);
      const imgs = p.images || [];
      for (let i = 0; i < imgs.length; i++) await db.runAsync('INSERT INTO post_images (post_id, uri, position) VALUES (?,?,?)', [id, imgs[i], i]);
      postMap[p.id] = id;
    }

    // Bài đã bị xoá trên máy chủ -> xoá khỏi bộ nhớ đệm (bài chưa đồng bộ, remote_id NULL, được giữ lại)
    const local = await db.getAllAsync('SELECT id, remote_id FROM posts WHERE remote_id IS NOT NULL');
    for (const l of local) if (!postMap[l.remote_id]) await db.runAsync('DELETE FROM posts WHERE id = ?', [l.id]);

    const commentMap = new Map();
    for (const c of comments) {
      const pid = postMap[c.post_id];
      const uid = userMap[c.user_id];
      if (!pid || !uid) continue;
      const ex = await db.getFirstAsync('SELECT id FROM comments WHERE remote_id = ?1 OR upload_id = ?1', [c.id]);
      if (ex) {
        await db.runAsync('UPDATE comments SET content = ?, remote_id = ?, upload_id = NULL WHERE id = ?', [c.content, c.id, ex.id]);
        commentMap.set(c.id, ex.id);
      } else {
        const row = await db.runAsync('INSERT INTO comments (remote_id, post_id, user_id, content, created_at) VALUES (?,?,?,?,?)', [c.id, pid, uid, c.content, iso(c.created_at)]);
        commentMap.set(c.id, row.lastInsertRowId);
      }
    }
    for (const c of comments) {
      const localId = commentMap.get(c.id);
      if (!localId) continue;
      await db.runAsync('UPDATE comments SET reply_to_id = ? WHERE id = ?', [commentMap.get(c.reply_to_id) ?? null, localId]);
    }
    const lc = await db.getAllAsync('SELECT id, remote_id FROM comments WHERE remote_id IS NOT NULL');
    for (const l of lc) if (!commentMap.has(l.remote_id)) await db.runAsync('DELETE FROM comments WHERE id = ?', [l.id]);

    if (commentLikes) {
      await db.runAsync('DELETE FROM comment_likes WHERE pending = 0');
      for (const l of commentLikes) {
        const commentId = commentMap.get(l.comment_id);
        const userId = userMap[l.user_id];
        if (commentId && userId) {
          await db.runAsync('INSERT OR IGNORE INTO comment_likes (comment_id, user_id) VALUES (?,?)', [commentId, userId]);
        }
      }
    }

    await db.runAsync('DELETE FROM likes');
    for (const l of likes) {
      const pid = postMap[l.post_id];
      const uid = userMap[l.user_id];
      if (pid && uid) await db.runAsync('INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?,?)', [uid, pid]);
    }

    if (friendships) {
      await db.runAsync('DELETE FROM feed_friends WHERE viewer_id = ?', [myLocalId]);
      for (const friendship of friendships) {
        const friendId = friendship.requester_id === me.remote_id ? friendship.recipient?.id : friendship.requester?.id;
        if (friendId) {
          await db.runAsync('INSERT OR IGNORE INTO feed_friends (viewer_id, friend_remote_id) VALUES (?,?)', [myLocalId, friendId]);
        }
      }
    }
  });
}

// Đồng bộ đầy đủ: đẩy trước, kéo sau. Trả về { pending } = số bài còn chờ đẩy lên (khi offline).
export function syncAll(myLocalId) {
  return serial(async () => {
    let pushErr = null;
    let pullErr = null;
    try {
      await pushPendingInner(myLocalId);
    } catch (e) {
      pushErr = e;
    }
    try {
      await pullInner(myLocalId);
    } catch (e) {
      pullErr = e;
    }
    const db = await getDb();
    const row = await db.getFirstAsync('SELECT COUNT(*) AS n FROM posts WHERE remote_id IS NULL AND user_id = ?', [myLocalId]);
    if (pullErr && (pushErr || pullErr.status === 401)) throw pullErr;
    if (pushErr && pushErr.status === 401) throw pushErr;
    return { pending: row.n };
  });
}

// ---------- Thao tác lẻ ----------
export function savePostEdit(user, postId, changes) {
  return serial(async () => {
    const db = await getDb();
    const post = await db.getFirstAsync('SELECT * FROM posts WHERE id = ? AND user_id = ?', [postId, user.id]);
    if (!post) throw new Error('Không tìm thấy bài viết của bạn.');

    if (!post.remote_id) {
      await updateOwnedPost(post.id, user.id, { ...post, ...changes });
      return { pending: true };
    }
    if (!user.remote_id) throw new Error('Vui lòng đăng nhập lại để chỉnh sửa bài đã đăng.');

    const body = { ...changes };
    if (changes.images) {
      body.images = [];
      for (const uri of changes.images) {
        body.images.push(/^(https?:|asset:)/.test(uri) ? uri : await api.uploadImage(uri));
      }
    }
    const rows = await api.rest(`posts?id=eq.${post.remote_id}&user_id=eq.${user.remote_id}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body,
    });
    if (!rows?.[0]) throw new Error('Bài viết đã bị xóa hoặc bạn không có quyền chỉnh sửa.');
    await updateOwnedPost(post.id, user.id, rows[0]);
    return { pending: false };
  });
}

export async function removePost(post) {
  if (post.remote_id) await api.rest(`posts?id=eq.${post.remote_id}`, { method: 'DELETE' });
  await deletePost(post.id);
}

export async function pushLike(localPostId, liked, myLocalId) {
  try {
    const db = await getDb();
    const post = await db.getFirstAsync('SELECT remote_id FROM posts WHERE id = ?', [localPostId]);
    const me = await db.getFirstAsync('SELECT remote_id FROM users WHERE id = ?', [myLocalId]);
    if (!post?.remote_id || !me?.remote_id) return;
    if (liked) {
      await api.rest('likes?on_conflict=post_id,user_id', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates',
        body: { post_id: post.remote_id, user_id: me.remote_id },
      });
    } else {
      await api.rest(`likes?post_id=eq.${post.remote_id}&user_id=eq.${me.remote_id}`, { method: 'DELETE' });
    }
  } catch {
    // offline: lượt thích vẫn lưu trên máy, bỏ qua lỗi mạng
  }
}
