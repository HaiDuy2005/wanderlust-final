import { getDb } from './database';

const COLS = 'id, remote_id, name, email, bio, city, avatar, cover, created_at';

export async function getUserById(id) {
  const db = await getDb();
  return db.getFirstAsync(`SELECT ${COLS} FROM users WHERE id = ?`, [id]);
}

export async function getUserByRemoteId(remoteId) {
  const db = await getDb();
  return db.getFirstAsync(`SELECT ${COLS} FROM users WHERE remote_id = ?`, [remoteId]);
}

export async function listRecoveryEmailHints() {
  const db = await getDb();
  // Chỉ hồ sơ đã đăng nhập trên máy có email. Hồ sơ đồng bộ từ xa không chứa email.
  const rows = await db.getAllAsync(`
    SELECT DISTINCT substr(email, 1, 1) || '•••' || substr(email, instr(email, '@')) AS hint
    FROM users
    WHERE remote_id IS NOT NULL AND instr(email, '@') > 1
    LIMIT 5
  `);
  return rows.map(({ hint }) => hint);
}

export async function updateUser(id, { name, bio, city, avatar, cover }) {
  const db = await getDb();
  await db.runAsync('UPDATE users SET name = ?, bio = ?, city = ?, avatar = ?, cover = ? WHERE id = ?', [name.trim(), bio.trim(), city.trim(), avatar ?? null, cover ?? null, id]);
  return getUserById(id);
}
