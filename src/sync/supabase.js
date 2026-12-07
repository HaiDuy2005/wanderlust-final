// Máy khách Supabase viết bằng fetch (không cần cài thêm thư viện).
// Gồm: đăng ký/đăng nhập (GoTrue), đọc/ghi bảng (PostgREST), tải ảnh lên Storage.
import { SUPABASE_URL, SUPABASE_KEY, BUCKET } from '../config';
import { getSetting, setSetting } from '../db/database';

export class NetworkError extends Error {}
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let session = null; // { access_token, refresh_token, expires_at, user_id, email }
let loaded = false;

async function rawFetch(url, options = {}, timeout = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } catch (e) {
    throw new NetworkError('Không kết nối được máy chủ. Hãy kiểm tra Internet và thử lại.');
  } finally {
    clearTimeout(timer);
  }
}

function parseError(body, status) {
  const msg = body?.error_description || body?.msg || body?.message || body?.error || '';
  if (/invalid login credentials/i.test(msg)) return 'Email hoặc mật khẩu không đúng.';
  if (/already (been )?registered/i.test(msg)) return 'Email này đã được đăng ký.';
  if (/email not confirmed/i.test(msg)) return 'Email chưa được xác nhận. Hãy tắt "Confirm email" trong Supabase (xem README).';
  if (/rate limit/i.test(msg)) return 'Thao tác quá nhanh, vui lòng thử lại sau ít phút.';
  if (/password/i.test(msg)) return 'Mật khẩu không hợp lệ (tối thiểu 6 ký tự).';
  if (/valid email|invalid.*email/i.test(msg)) return 'Email không hợp lệ.';
  return msg || `Lỗi máy chủ (${status}).`;
}

async function readJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

async function authRequest(path, body, { method = 'POST', accessToken } = {}) {
  const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await rawFetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method,
    headers,
    body: JSON.stringify(body),
  });
  const data = await readJson(res);
  if (!res.ok) {
    const code = res.headers.get('x-sb-error-code') || data?.error_code ||
      (typeof data?.code === 'string' ? data.code : undefined);
    throw new ApiError(parseError(data, res.status), res.status, code);
  }
  return data;
}

// ---------- Phiên đăng nhập (lưu trong bảng settings của SQLite) ----------
function toSession(d) {
  return {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
    user_id: d.user.id,
    email: d.user.email,
  };
}

async function saveSession(s) {
  session = s;
  loaded = true;
  await setSetting('session', s ? JSON.stringify(s) : null);
}

export async function loadSession() {
  if (!loaded) {
    const raw = await getSetting('session');
    try {
      session = raw ? JSON.parse(raw) : null;
    } catch {
      session = null;
    }
    loaded = true;
  }
  return session;
}

export async function signUp(name, email, password) {
  const d = await authRequest('signup', { email, password, data: { name } });
  if (!d?.access_token) {
    throw new ApiError('Tài khoản đã được tạo nhưng đang bắt xác nhận email. Hãy tắt "Confirm email" trong Supabase (xem README) rồi đăng nhập lại.', 0);
  }
  await saveSession(toSession(d));
  return session;
}

export async function signIn(email, password) {
  const d = await authRequest('token?grant_type=password', { email, password });
  await saveSession(toSession(d));
  return session;
}

export async function signOut() {
  await saveSession(null);
}

export async function sendRecoveryCode(email) {
  try {
    await authRequest('recover', { email });
  } catch (error) {
    if (error.code === 'user_not_found') return;
    throw error;
  }
}

export async function verifyRecoveryCode(email, code) {
  const data = await authRequest('verify', { email, token: code, type: 'recovery' });
  if (!data?.access_token) throw new ApiError('Không xác minh được mã. Hãy yêu cầu mã mới.', 0);
  return data.access_token;
}

export async function verifyRecoveryLink(link) {
  const prefix = `${SUPABASE_URL}/auth/v1/verify?`;
  const url = link.trim();
  const query = url.startsWith(prefix) ? url.slice(prefix.length).split('#', 1)[0] : '';
  const type = query.match(/(?:^|&)type=([^&]*)/)?.[1];
  const tokenHash = query.match(/(?:^|&)token(?:_hash)?=([A-Za-z0-9_-]{32,256})(?:&|$)/)?.[1];
  if (type !== 'recovery' || !tokenHash) {
    throw new ApiError('Hãy sao chép liên kết đặt lại mật khẩu từ email Wanderlust.', 0, 'invalid_recovery_link');
  }

  const data = await authRequest('verify', { token_hash: tokenHash, type: 'recovery' });
  if (!data?.access_token || !data.user?.email) {
    throw new ApiError('Không xác minh được liên kết. Hãy yêu cầu email mới.', 0);
  }
  return { accessToken: data.access_token, email: data.user.email };
}

export async function updateRecoveredPassword(accessToken, password) {
  await authRequest('user', { password }, { method: 'PUT', accessToken });
}

let refreshing = null;
function refresh() {
  if (!refreshing) {
    refreshing = (async () => {
      if (!session) throw new ApiError('Phiên đăng nhập đã hết hạn.', 401);
      try {
        const d = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
        await saveSession(toSession(d));
      } catch (e) {
        if (e instanceof ApiError) {
          await saveSession(null); // refresh token bị từ chối -> phải đăng nhập lại
          throw new ApiError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', 401);
        }
        throw e;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function token() {
  await loadSession();
  if (!session) return null;
  if (session.expires_at - 60 < Date.now() / 1000) await refresh();
  return session.access_token;
}

// ---------- PostgREST: đọc / ghi bảng ----------
export async function rest(path, { method = 'GET', body, prefer } = {}) {
  const run = async () => {
    const t = await token();
    const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
    if (t) headers.Authorization = `Bearer ${t}`;
    if (prefer) headers.Prefer = prefer;
    return rawFetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };
  let res = await run();
  if (res.status === 401 && session) {
    await refresh();
    res = await run();
  }
  const data = await readJson(res);
  if (!res.ok) throw new ApiError(data?.message || `Lỗi máy chủ (${res.status}).`, res.status, data?.code);
  return data;
}

// ---------- Storage: tải ảnh lên, trả về URL công khai ----------
export async function uploadImage(uri) {
  await loadSession();
  if (!session) throw new ApiError('Chưa đăng nhập.', 401);
  let blob;
  try {
    blob = await (await fetch(uri)).blob();
  } catch {
    throw new ApiError('Không đọc được file ảnh trên máy.', 0);
  }
  const name = `${session.user_id}/${Date.now()}_${Math.floor(Math.random() * 1e6)}.jpg`;
  const run = async () => {
    const t = await token();
    return rawFetch(
      `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${name}`,
      { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'image/jpeg' }, body: blob },
      90000
    );
  };
  let res = await run();
  if (res.status === 401) {
    await refresh();
    res = await run();
  }
  if (!res.ok) {
    const data = await readJson(res);
    throw new ApiError(data?.message || `Không tải được ảnh lên (${res.status}).`, res.status);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${name}`;
}
