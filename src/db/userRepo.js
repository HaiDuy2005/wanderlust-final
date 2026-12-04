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

export async function updateUser(id, { name, bio, city, avatar, cover }) {
  const db = await getDb();
  await db.runAsync('UPDATE users SET name = ?, bio = ?, city = ?, avatar = ?, cover = ? WHERE id = ?', [name.trim(), bio.trim(), city.trim(), avatar ?? null, cover ?? null, id]);
  return getUserById(id);
}
