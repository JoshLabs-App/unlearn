import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getShellKind } from '../bridge/native';
import {
  deleteAccount,
  fetchMe,
  logoutAccount,
  pollEmailLink,
  type EmailLinkStart,
  requestEmailCode,
  setStoredToken,
  verifyEmailCode,
  type AuthUser,
} from './accountApi';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  sendCode: (email: string) => Promise<EmailLinkStart>;
  pollLink: (pendingId: string) => Promise<'ok' | 'pending' | 'expired'>;
  verifyCode: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  removeAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchMe().then((u) => {
      if (active) {
        setUser(u);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const sendCode = useCallback(async (email: string) => requestEmailCode(email), []);

  const pollLink = useCallback(async (pendingId: string) => {
    const shell = getShellKind();
    const label = shell === 'ios' ? 'iOS' : shell === 'android' ? 'Android' : 'Web';
    const res = await pollEmailLink(pendingId, label);
    if (typeof res === 'string') return res;
    setStoredToken(res.token);
    setUser(res.user);
    return 'ok' as const;
  }, []);

  const verifyCode = useCallback(async (email: string, code: string) => {
    const shell = getShellKind();
    const label = shell === 'ios' ? 'iOS' : shell === 'android' ? 'Android' : 'Web';
    const res = await verifyEmailCode(email, code, label);
    setStoredToken(res.token);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    await logoutAccount();
    setUser(null);
  }, []);

  const removeAccount = useCallback(async () => {
    await deleteAccount();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, sendCode, pollLink, verifyCode, logout, removeAccount }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
