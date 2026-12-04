import React, { createContext, useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { AppState } from 'react-native';
import { initDatabase } from '../db/database';
import * as userRepo from '../db/userRepo';
import * as api from '../sync/supabase';
import * as sync from '../sync/sync';
import { listIncomingFriendRequestIds } from '../sync/friends';
import { isConfigured, SYNC_INTERVAL } from '../config';

const AuthContext = createContext(null);
const FRIEND_REQUEST_INTERVAL = 8000;

const NOT_CONFIGURED = 'Chưa cấu hình máy chủ. Mở file src/config.js và điền Supabase URL + key (xem README.md).';

export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUserState] = useState(null);
  const [dbError, setDbError] = useState(null);
  const [version, setVersion] = useState(0); // tăng mỗi khi dữ liệu thay đổi để màn hình tải lại
  const [incomingFriendRequestIds, setIncomingFriendRequestIds] = useState([]);
  const userRef = useRef(null);
  const friendRequestCheck = useRef(null);

  const setUser = useCallback((u) => {
    if (userRef.current?.remote_id !== u?.remote_id) {
      friendRequestCheck.current = null;
      setIncomingFriendRequestIds([]);
    }
    userRef.current = u;
    setUserState(u);
  }, []);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const refreshIncomingFriendRequests = useCallback(async ({ skipIfRunning = false } = {}) => {
    const userId = userRef.current?.remote_id;
    if (!userId || (skipIfRunning && friendRequestCheck.current)) return;
    const check = {};
    friendRequestCheck.current = check;
    try {
      const ids = await listIncomingFriendRequestIds(userId);
      if (check === friendRequestCheck.current) {
        setIncomingFriendRequestIds((current) =>
          ids.length === current.length && ids.every((id, index) => id === current[index]) ? current : ids
        );
      }
    } catch {
      // Giữ số gần nhất khi mất kết nối.
    } finally {
      if (check === friendRequestCheck.current) friendRequestCheck.current = null;
    }
  }, []);

  // Đồng bộ với máy chủ. Trả về { pending } hoặc null nếu thất bại (offline...).
  const syncNow = useCallback(async () => {
    const u = userRef.current;
    if (!u || !isConfigured()) return null;
    try {
      const res = await sync.syncAll(u.id);
      bump();
      return res;
    } catch (e) {
      if (e?.status === 401) setUser(null); // phiên hết hạn -> về màn đăng nhập
      return null;
    }
  }, [bump, setUser]);

  // Hoàn tất đăng nhập: lấy hồ sơ, tạo bản ghi trên máy, tải dữ liệu về rồi mới vào app
  const finishLogin = useCallback(
    async (session, fallbackName) => {
      const profile = await sync.ensureMyProfile(session, fallbackName);
      const localId = await sync.upsertLocalUser(profile);
      try {
        await sync.syncAll(localId);
      } catch {
        // offline: vẫn vào app với dữ liệu đã lưu trên máy
      }
      setUser(await userRepo.getUserById(localId));
      bump();
    },
    [setUser, bump]
  );

  useEffect(() => {
    (async () => {
      try {
        await initDatabase();
        if (isConfigured()) {
          const s = await api.loadSession();
          if (s) {
            const local = await userRepo.getUserByRemoteId(s.user_id);
            if (local) setUser(local);
            else {
              try {
                await finishLogin(s);
              } catch {
                /* chưa có mạng: người dùng sẽ đăng nhập lại */
              }
            }
          }
        }
      } catch (e) {
        setDbError(e?.message || 'Không khởi tạo được cơ sở dữ liệu.');
      } finally {
        setReady(true);
      }
    })();
  }, [setUser, finishLogin]);

  // Tự đồng bộ: khi có người dùng, khi app quay lại màn hình, và định kỳ
  useEffect(() => {
    if (!user) return undefined;
    syncNow();
    refreshIncomingFriendRequests();
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      if (!sync.isSyncing()) syncNow();
    }, SYNC_INTERVAL);
    const friendRequestTimer = setInterval(() => {
      if (AppState.currentState === 'active') refreshIncomingFriendRequests({ skipIfRunning: true });
    }, FRIEND_REQUEST_INTERVAL);
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      syncNow();
      refreshIncomingFriendRequests();
    });
    return () => {
      clearInterval(timer);
      clearInterval(friendRequestTimer);
      sub.remove();
    };
  }, [user?.id, syncNow, refreshIncomingFriendRequests]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(
    async (email, password) => {
      if (!isConfigured()) throw new Error(NOT_CONFIGURED);
      const s = await api.signIn(email.trim().toLowerCase(), password);
      await finishLogin(s);
    },
    [finishLogin]
  );

  const register = useCallback(
    async (name, email, password) => {
      if (!isConfigured()) throw new Error(NOT_CONFIGURED);
      const s = await api.signUp(name.trim(), email.trim().toLowerCase(), password);
      await finishLogin(s, name.trim());
    },
    [finishLogin]
  );

  const logout = useCallback(async () => {
    await api.signOut();
    setUser(null);
  }, [setUser]);

  const updateProfile = useCallback(
    async (data) => {
      const u = userRef.current;
      const updated = await sync.saveMyProfile(u, data);
      if (userRef.current?.id === u.id) setUser(updated);
      bump();
    },
    [setUser, bump]
  );

  const value = useMemo(
    () => ({
      ready, user, dbError, version, bump, syncNow, login, register, logout, updateProfile,
      incomingFriendRequests: incomingFriendRequestIds.length, incomingFriendRequestIds, refreshIncomingFriendRequests,
    }),
    [ready, user, dbError, version, bump, syncNow, login, register, logout, updateProfile, incomingFriendRequestIds, refreshIncomingFriendRequests]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
