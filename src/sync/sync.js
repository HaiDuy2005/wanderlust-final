// Đồng bộ giữa SQLite (trên máy) và Supabase (máy chủ chung).
//  - pushPending: đẩy bài viết / bình luận tạo khi offline lên máy chủ
//  - pull: tải toàn bộ hồ sơ, bài viết, bình luận, lượt thích về SQLite
import { getDb } from '../db/database';
import { updateUser } from '../db/userRepo';
import { deletePost } from '../db/postRepo';
import * as api from './supabase';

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
     WHERE c.remote_id IS NULL AND c.user_id = ? AND p.remote_id IS NOT NULL ORDER BY c.created_at ASC`,
    [myLocalId]
  );
  for (const c of comments) {
    const rows = await api.rest('comments', {
      method: 'POST',
      prefer: 'return=representation',
      body: { post_id: c.post_remote, user_id: me.remote_id, content: c.content, created_at: c.created_at },
    });
    await db.runAsync('UPDATE comments SET remote_id = ? WHERE id = ?', [rows[0].id, c.id]);
  }
}

// ---------- Kéo dữ liệu từ máy chủ về SQLite ----------
async function pullInner() {
  const [profiles, posts, comments, likes] = await Promise.all([
    api.rest('profiles?select=*'),
    api.rest('posts?select=*&order=created_at.desc&limit=300'),
    api.rest('comments?select=*&order=created_at.asc&limit=3000'),
    api.rest('likes?select=*&limit=10000'),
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

    const commentKeep = new Set();
    for (const c of comments) {
      const pid = postMap[c.post_id];
      const uid = userMap[c.user_id];
      if (!pid || !uid) continue;
      commentKeep.add(c.id);
      const ex = await db.getFirstAsync('SELECT id FROM comments WHERE remote_id = ?', [c.id]);
      if (ex) await db.runAsync('UPDATE comments SET content = ? WHERE id = ?', [c.content, ex.id]);
      else await db.runAsync('INSERT INTO comments (remote_id, post_id, user_id, content, created_at) VALUES (?,?,?,?,?)', [c.id, pid, uid, c.content, iso(c.created_at)]);
    }
    const lc = await db.getAllAsync('SELECT id, remote_id FROM comments WHERE remote_id IS NOT NULL');
    for (const l of lc) if (!commentKeep.has(l.remote_id)) await db.runAsync('DELETE FROM comments WHERE id = ?', [l.id]);

    await db.runAsync('DELETE FROM likes');
    for (const l of likes) {
      const pid = postMap[l.post_id];
      const uid = userMap[l.user_id];
      if (pid && uid) await db.runAsync('INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?,?)', [uid, pid]);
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
      await pullInner();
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
