import { isNativeShell } from '../bridge/native';
import type { GameState } from '../game/types';

export interface AuthUser {
  id: string;
  email: string;
  provider: string;
}

export interface LeaderboardRow {
  user_id: string;
  nickname: string;
  total_xp: number;
}

export interface MyRankInfo {
  rank: number;
  totalPlayers: number;
}

const TOKEN_KEY = 'unlearn.auth.token.v2';
const PROD_API_ORIGIN = 'https://unlearn.joshlabs.app';

export function getApiBase(): string {
  if (typeof window === 'undefined') return PROD_API_ORIGIN;
  if (isNativeShell()) return PROD_API_ORIGIN;
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return PROD_API_ORIGIN;
  }
  return '';
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const url = `${getApiBase()}${path}`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { ...init, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `http_${res.status}`);
      }
      return data as T;
    } catch (e) {
      lastErr = e;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('network_error');
}

export interface EmailLinkStart {
  pendingId?: string;
  pick?: number;
}

export async function requestEmailCode(email: string): Promise<EmailLinkStart> {
  return apiFetch<EmailLinkStart>('/api/auth/request-code', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

/** 邮件「确认登录」后原窗口换会话：409 还没确认，401 已失效（JoshLabs 标准登录） */
export async function pollEmailLink(
  pendingId: string,
  deviceLabel: string,
): Promise<{ token: string; user: AuthUser } | 'pending' | 'expired'> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pendingId, deviceLabel }),
    });
    if (res.status === 409) return 'pending';
    if (!res.ok) return res.status === 401 ? 'expired' : 'pending';
    return (await res.json()) as { token: string; user: AuthUser };
  } catch {
    return 'pending';
  }
}

export async function verifyEmailCode(email: string, code: string, deviceLabel: string): Promise<{ token: string; user: AuthUser }> {
  return apiFetch('/api/auth/verify-code', {
    method: 'POST',
    body: JSON.stringify({ email, code, deviceLabel }),
  });
}

export async function signInWithAppleToken(idToken: string, email?: string): Promise<{ token: string; user: AuthUser }> {
  return apiFetch('/api/auth/apple', {
    method: 'POST',
    body: JSON.stringify({ idToken, email, deviceLabel: 'iOS' }),
  });
}

export async function fetchMe(): Promise<AuthUser | null> {
  if (!getStoredToken()) return null;
  try {
    const res = await apiFetch<{ user: AuthUser }>('/api/me');
    return res.user;
  } catch {
    return null;
  }
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    /* ignore */
  }
  setStoredToken(null);
}

export async function deleteAccount(): Promise<void> {
  await apiFetch('/api/account', { method: 'DELETE' });
  setStoredToken(null);
}

export async function pullCloudSave(): Promise<GameState | null> {
  if (!getStoredToken()) return null;
  try {
    const res = await apiFetch<{ data: { state: GameState; syncedAt: number } | null }>('/api/sync');
    return res.data?.state ?? null;
  } catch {
    return null;
  }
}

export async function pushCloudSave(state: GameState): Promise<void> {
  if (!getStoredToken()) return;
  try {
    await apiFetch('/api/sync', {
      method: 'PUT',
      body: JSON.stringify({ state }),
    });
  } catch {
    /* silent offline sync */
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
export function pushCloudSaveDebounced(state: GameState) {
  if (!getStoredToken()) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void pushCloudSave(state), 1200);
}

export async function pushLeaderboardNow(nickname: string, totalXp: number): Promise<void> {
  if (!getStoredToken()) return;
  try {
    await apiFetch('/api/leaderboard', {
      method: 'PUT',
      body: JSON.stringify({ nickname, totalXp }),
    });
  } catch {
    /* silent */
  }
}

let lbTimer: ReturnType<typeof setTimeout> | null = null;
export function pushLeaderboardDebounced(nickname: string, totalXp: number) {
  if (!getStoredToken()) return;
  if (lbTimer) clearTimeout(lbTimer);
  lbTimer = setTimeout(() => void pushLeaderboardNow(nickname, totalXp), 1500);
}

export async function fetchLeaderboard(limit = 15): Promise<LeaderboardRow[]> {
  try {
    const res = await apiFetch<{ rows: LeaderboardRow[] }>(`/api/leaderboard?limit=${limit}`);
    return res.rows ?? [];
  } catch {
    return [];
  }
}

export async function fetchMyRank(myTotalXp: number): Promise<MyRankInfo | null> {
  try {
    return await apiFetch<MyRankInfo>(`/api/leaderboard/rank?xp=${Math.max(0, Math.floor(myTotalXp))}`);
  } catch {
    return null;
  }
}
