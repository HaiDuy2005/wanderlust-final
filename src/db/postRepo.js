import { getDb } from './database';
import { normalizeText } from '../utils/format';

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
  const order =
    sort === 'latest'
      ? 'p.created_at DESC'
      : // "Dành cho bạn": ưu tiên bài đánh giá cao rồi đến bài mới
        'p.rating DESC, p.created_at DESC';
  const rows = await db.getAllAsync(`${BASE_SELECT} ORDER BY ${order} LIMIT ?2 OFFSET ?3`, [userId, limit, offset]);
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
export async function getComments(postId) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT c.*, u.name AS author_name, u.avatar AS author_avatar
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ? ORDER BY c.created_at ASC`,
    [postId]
  );
}

export async function addComment(postId, userId, content) {
  const db = await getDb();
  await db.runAsync('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?,?,?,?)', [postId, userId, content, new Date().toISOString()]);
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

// Tìm bài viết liên quan theo tên điểm đến / tiêu đề (không phân biệt dấu)
export async function searchPosts({ userId, keyword }) {
  const db = await getDb();
  const rows = await db.getAllAsync(`${BASE_SELECT} ORDER BY p.created_at DESC`, [userId]);
  const kw = normalizeText(keyword);
  const filtered = rows.filter(
    (r) => normalizeText(r.destination).includes(kw) || normalizeText(r.title).includes(kw) || normalizeText(r.address || '').includes(kw)
  );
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
