import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { setSaved, setLiked } from '../db/postRepo';
import { notify } from './notify';
import { pushLike } from '../sync/sync';

// Hook dùng chung: lưu / thích bài viết, cập nhật giao diện ngay (optimistic) rồi ghi vào SQLite
export default function usePostActions(setPosts, { removeOnUnsave = false } = {}) {
  const { user, bump } = useAuth();

  const patch = useCallback(
    (id, fn) => setPosts((list) => list.map((p) => (p.id === id ? fn(p) : p))),
    [setPosts]
  );

  const toggleSave = useCallback(
    async (post) => {
      const next = !post.is_saved;
      if (removeOnUnsave && !next) setPosts((list) => list.filter((p) => p.id !== post.id));
      else patch(post.id, (p) => ({ ...p, is_saved: next }));
      try {
        await setSaved(user.id, post.id, next);
        notify(next ? 'Đã lưu bài viết' : 'Đã bỏ lưu bài viết');
        bump();
      } catch {
        patch(post.id, (p) => ({ ...p, is_saved: !next }));
        notify('Không lưu được bài viết, thử lại nhé.');
      }
    },
    [user, patch, setPosts, removeOnUnsave, bump]
  );

  const toggleLike = useCallback(
    async (post) => {
      const next = !post.is_liked;
      patch(post.id, (p) => ({ ...p, is_liked: next, like_count: p.like_count + (next ? 1 : -1) }));
      try {
        await setLiked(user.id, post.id, next);
        pushLike(post.id, next, user.id);
      } catch {
        patch(post.id, (p) => ({ ...p, is_liked: !next, like_count: p.like_count + (next ? -1 : 1) }));
      }
    },
    [user, patch]
  );

  return { toggleSave, toggleLike };
}
