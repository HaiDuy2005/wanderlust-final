import { getDb } from './database';
import { normalizeText } from '../utils/format';
import { distanceBetweenKm, hasMapCoordinate } from '../utils/maps';

const BASE_SELECT = `
  SELECT p.*, u.name AS author_name, u.avatar AS author_avatar, u.remote_id AS author_remote_id,
    (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
    EXISTS(SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = ?1) AS is_saved,
    EXISTS(SELECT 1 FROM likes l2 WHERE l2.post_id = p.id AND l2.user_id = ?1) AS is_liked
  FROM posts p JOIN users u ON u.id = p.user_id
`;

async function attachImages(db, rows) {
  if (rows.length === 0) return rows;
  const ids = rows.map((r) => r.id);
  const imgs = await db.getAllAsync(
    `SELECT post_id, uri FROM post_images WHERE post_id IN (${ids.map(() => '?').join(',')}) ORDER BY post_id, position`,
    ids
  );
  const byPost = {};
  imgs.forEach((i) => (byPost[i.post_id] ||= []).push(i.uri));
  return rows.map((r) => ({
    ...r,
    is_saved: !!r.is_saved,
    is_liked: !!r.is_liked,
    images: byPost[r.id] || [],
  }));
}

// Bảng tin: phân trang bằng LIMIT/OFFSET cho FlatList (onEndReached)
export async function getFeed({ userId, sort = 'foryou', limit = 10, offset = 0 }) {
  const db = await getDb();
  const order = sort === 'latest' ? 'p.created_at DESC, p.id DESC' : `
    (p.user_id = ?1 OR EXISTS (
      SELECT 1 FROM feed_friends f
      WHERE f.viewer_id = ?1 AND f.friend_remote_id = u.remote_id
    )) DESC,
    p.created_at DESC,
    (p.user_id = ?1) DESC,
    p.id DESC
  `;
  const rows = await db.getAllAsync(
    `${BASE_SELECT} ORDER BY ${order} LIMIT ?2 OFFSET ?3`,
    [userId, limit, offset]
  );
  return attachImages(db, rows);
}

export async function getPostById(id, userId) {
  const db = await getDb();
  const rows = await db.getAllAsync(`${BASE_SELECT} WHERE p.id = ?2`, [userId, id]);
  const list = await attachImages(db, rows);
  return list[0] || null;
}

export async function getPostsByUser(userId, viewerId) {
  const db = await getDb();
  const rows = await db.getAllAsync(`${BASE_SELECT} WHERE p.user_id = ?2 ORDER BY p.created_at DESC`, [viewerId, userId]);
  return attachImages(db, rows);
}

export async function getPostsWithLocation(viewerId) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `${BASE_SELECT} WHERE p.latitude IS NOT NULL AND p.longitude IS NOT NULL ORDER BY p.created_at DESC`,
    [viewerId]
  );
  return attachImages(db, rows);
}

export async function createPost({ userId, title, content, destination, category, rating, travelDate, latitude, longitude, address, images }) {
  const db = await getDb();
  let postId;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      `INSERT INTO posts (user_id, title, content, destination, category, rating, travel_date, latitude, longitude, address, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [userId, title, content, destination, category || 'thiennhien', rating, travelDate, latitude ?? null, longitude ?? null, address ?? null, new Date().toISOString()]
    );
    postId = res.lastInsertRowId;
    for (let i = 0; i < images.length; i++) {
      await db.runAsync('INSERT INTO post_images (post_id, uri, position) VALUES (?,?,?)', [postId, images[i], i]);
    }
  });
  return postId;
}

export async function deletePost(id) {
  const db = await getDb();
  await db.runAsync('DELETE FROM posts WHERE id = ?', [id]);
}

export async function updateOwnedPost(id, userId, post) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE posts SET title = ?, content = ?, destination = ?, category = ?, rating = ?,
        travel_date = ?, latitude = ?, longitude = ?, address = ? WHERE id = ? AND user_id = ?`,
      [post.title, post.content, post.destination, post.category ?? 'thiennhien', post.rating,
        post.travel_date, post.latitude, post.longitude, post.address, id, userId]
    );
    if (!result.changes) throw new Error('Không tìm thấy bài viết của bạn.');
    if (!post.images) return;

    await db.runAsync('DELETE FROM post_images WHERE post_id = ?', [id]);
    for (const [position, uri] of post.images.entries()) {
      await db.runAsync('INSERT INTO post_images (post_id, uri, position) VALUES (?, ?, ?)', [id, uri, position]);
    }
  });
}

// ---------- Lưu bài yêu thích ----------
export async function setSaved(userId, postId, saved) {
  const db = await getDb();
  if (saved) {
    await db.runAsync('INSERT OR IGNORE INTO saved_posts (user_id, post_id, saved_at) VALUES (?,?,?)', [userId, postId, new Date().toISOString()]);
  } else {
    await db.runAsync('DELETE FROM saved_posts WHERE user_id = ? AND post_id = ?', [userId, postId]);
  }
}

export async function getSavedPosts(userId) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `${BASE_SELECT} JOIN saved_posts sp ON sp.post_id = p.id AND sp.user_id = ?1 ORDER BY sp.saved_at DESC`,
    [userId]
  );
  return attachImages(db, rows);
}

export async function setLiked(userId, postId, liked) {
  const db = await getDb();
  if (liked) await db.runAsync('INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?,?)', [userId, postId]);
  else await db.runAsync('DELETE FROM likes WHERE user_id = ? AND post_id = ?', [userId, postId]);
}

// ---------- Bình luận ----------
export async function getComments(postId, viewerId) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT c.*, u.name AS author_name, u.avatar AS author_avatar, parent_author.name AS reply_to_name,
       (SELECT COUNT(*) FROM comment_likes l WHERE l.comment_id = c.id AND l.liked = 1) AS like_count,
       EXISTS(SELECT 1 FROM comment_likes l WHERE l.comment_id = c.id AND l.user_id = ?2 AND l.liked = 1) AS is_liked
     FROM comments c JOIN users u ON u.id = c.user_id
     LEFT JOIN comments parent ON parent.id = c.reply_to_id AND parent.post_id = c.post_id
     LEFT JOIN users parent_author ON parent_author.id = parent.user_id
     WHERE c.post_id = ?1 ORDER BY c.created_at, c.id`,
    [postId, viewerId ?? null]
  );
}

export async function addComment(postId, userId, content, replyToId = null) {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT INTO comments (post_id, user_id, content, created_at, reply_to_id)
     SELECT ?1, ?2, ?3, ?4, ?5
     WHERE ?5 IS NULL OR EXISTS (SELECT 1 FROM comments WHERE id = ?5 AND post_id = ?1)`,
    [postId, userId, content, new Date().toISOString(), replyToId]
  );
  if (!result.changes) throw new Error('Bình luận bạn đang trả lời không còn tồn tại.');
}

export async function setCommentLiked(userId, commentId, liked) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO comment_likes (comment_id, user_id, liked, pending) VALUES (?, ?, ?, 1)
     ON CONFLICT(comment_id, user_id) DO UPDATE SET liked = excluded.liked, pending = 1`,
    [commentId, userId, liked ? 1 : 0]
  );
}

// ---------- Khám phá / tìm kiếm điểm đến ----------
// Gom bài viết theo điểm đến: tên, số bài, điểm trung bình, ảnh đại diện
export async function getDestinations({ category = 'all', keyword = '' } = {}) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT p.destination, p.category, COUNT(*) AS post_count, ROUND(AVG(p.rating),1) AS avg_rating,
       MAX(p.created_at) AS last_post,
       (SELECT address FROM posts p3 WHERE p3.destination = p.destination AND p3.address IS NOT NULL LIMIT 1) AS address,
       (SELECT uri FROM post_images pi JOIN posts p2 ON p2.id = pi.post_id
         WHERE p2.destination = p.destination ORDER BY p2.created_at DESC, pi.position LIMIT 1) AS cover
     FROM posts p GROUP BY p.destination ORDER BY post_count DESC, avg_rating DESC`
  );
  const kw = normalizeText(keyword);
  return rows.filter((r) => {
    if (category !== 'all' && r.category !== category) return false;
    if (kw && !normalizeText(r.destination).includes(kw)) return false;
    return true;
  });
}

export const NEARBY_RADIUS_KM = 50;

export async function getNearbyDestinations({ origin, category = 'all', keyword = '' }) {
  if (!hasMapCoordinate(origin)) return [];

  const db = await getDb();
  const [destinations, points] = await Promise.all([
    getDestinations({ keyword }),
    db.getAllAsync(
      `SELECT DISTINCT destination, latitude, longitude
       FROM posts WHERE latitude IS NOT NULL AND longitude IS NOT NULL
       ${category === 'all' ? '' : 'AND category = ?'}`,
      category === 'all' ? [] : [category]
    ),
  ]);

  const distances = new Map();
  for (const point of points) {
    if (!hasMapCoordinate(point)) continue;
    const distance = distanceBetweenKm(origin, point);
    if (distance > NEARBY_RADIUS_KM) continue;
    distances.set(point.destination, Math.min(distance, distances.get(point.destination) ?? Infinity));
  }

  const candidates = destinations
    .filter(({ destination }) => distances.has(destination))
    .map((destination) => ({ ...destination, distanceKm: distances.get(destination.destination) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const selected = new Set();
  return candidates.filter(({ destination }) => {
    const name = normalizeText(destination);
    if (selected.has(name)) return false;
    selected.add(name);
    return true;
  }).slice(0, 4);
}

// Tìm bài viết liên quan theo tên điểm đến / tiêu đề (không phân biệt dấu)
export async function searchPosts({ userId, keyword, origin, category = 'all' }) {
  const db = await getDb();
  const rows = await db.getAllAsync(`${BASE_SELECT} ORDER BY p.created_at DESC`, [userId]);
  const kw = normalizeText(keyword);
  const filtered = rows.filter((row) => {
    if (origin) {
      if (category !== 'all' && row.category !== category) return false;
      if (!hasMapCoordinate(row) || distanceBetweenKm(origin, row) > NEARBY_RADIUS_KM) return false;
    }
    return [row.destination, row.title, row.address || ''].some((value) => normalizeText(value).includes(kw));
  });
  return attachImages(db, filtered);
}

export async function getRecentSearches() {
  const db = await getDb();
  const rows = await db.getAllAsync('SELECT keyword FROM recent_searches ORDER BY searched_at DESC LIMIT 6');
  return rows.map((r) => r.keyword);
}

export async function addRecentSearch(keyword) {
  const k = keyword.trim();
  if (!k) return;
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO recent_searches (keyword, searched_at) VALUES (?,?)', [k, new Date().toISOString()]);
}

export async function clearRecentSearches() {
  const db = await getDb();
  await db.runAsync('DELETE FROM recent_searches');
}

export async function getUserStats(userId) {
  const db = await getDb();
  const r = await db.getFirstAsync(
    'SELECT COUNT(*) AS posts, COUNT(DISTINCT destination) AS places FROM posts WHERE user_id = ?',
    [userId]
  );
  return r;
}
