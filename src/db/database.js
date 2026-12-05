import * as SQLite from 'expo-sqlite';

// v2: thêm remote_id (khóa trên Supabase) để đồng bộ nhiều máy.
// SQLite trên máy đóng vai trò bộ nhớ đệm offline + nơi lưu bài yêu thích.
const DB_NAME = 'wanderlust_v2.db';
let dbPromise = null;

export function getDb() {
  if (!dbPromise) dbPromise = SQLite.openDatabaseAsync(DB_NAME);
  return dbPromise;
}

export async function initDatabase() {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      remote_id TEXT UNIQUE,
      name TEXT NOT NULL,
      email TEXT,
      bio TEXT DEFAULT '',
      city TEXT DEFAULT '',
      avatar TEXT,
      cover TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      remote_id TEXT UNIQUE,            -- NULL = bài chưa đồng bộ lên máy chủ
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      destination TEXT NOT NULL,
      category TEXT DEFAULT 'thiennhien',
      rating INTEGER NOT NULL DEFAULT 5,
      travel_date TEXT,
      latitude REAL,
      longitude REAL,
      address TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      uri TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS feed_friends (
      viewer_id INTEGER NOT NULL,
      friend_remote_id TEXT NOT NULL,
      PRIMARY KEY (viewer_id, friend_remote_id),
      FOREIGN KEY (viewer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Bài viết yêu thích: chỉ lưu trong SQLite trên máy (yêu cầu đề tài)
    CREATE TABLE IF NOT EXISTS saved_posts (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      saved_at TEXT NOT NULL,
      PRIMARY KEY (user_id, post_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      PRIMARY KEY (user_id, post_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      remote_id TEXT UNIQUE,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reply_to_id INTEGER REFERENCES comments(id) ON DELETE SET NULL,
      upload_id TEXT,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comment_likes (
      comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      liked INTEGER NOT NULL DEFAULT 1,
      pending INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (comment_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS recent_searches (
      keyword TEXT PRIMARY KEY,
      searched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_posts_dest ON posts(destination);
    CREATE INDEX IF NOT EXISTS idx_images_post ON post_images(post_id);
  `);
  const userColumns = await db.getAllAsync('PRAGMA table_info(users)');
  if (!userColumns.some(({ name }) => name === 'cover')) {
    await db.execAsync('ALTER TABLE users ADD COLUMN cover TEXT');
  }
  const commentColumns = await db.getAllAsync('PRAGMA table_info(comments)');
  if (!commentColumns.some(({ name }) => name === 'reply_to_id')) {
    await db.execAsync('ALTER TABLE comments ADD COLUMN reply_to_id INTEGER REFERENCES comments(id) ON DELETE SET NULL');
  }
  if (!commentColumns.some(({ name }) => name === 'upload_id')) {
    await db.execAsync('ALTER TABLE comments ADD COLUMN upload_id TEXT');
  }
  await db.execAsync('CREATE UNIQUE INDEX IF NOT EXISTS comments_upload_id ON comments(upload_id)');
  return db;
}

// ---------- settings (phiên đăng nhập) ----------
export async function getSetting(key) {
  const db = await getDb();
  const r = await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', [key]);
  return r ? r.value : null;
}

export async function setSetting(key, value) {
  const db = await getDb();
  if (value == null) await db.runAsync('DELETE FROM settings WHERE key = ?', [key]);
  else await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)', [key, String(value)]);
}
