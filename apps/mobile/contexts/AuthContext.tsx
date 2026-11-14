// Auth context shape copied from X/apps/mobile/contexts/AuthContext.tsx (onAuthStateChange
// subscription, signInWithApple/signInWithGoogle/signOut) — but WITHOUT the Cabinet-X-specific
// "exchange Supabase session for a custom backend token" layer, since this app has no
// backend of its own: the Supabase session itself is the source of truth (same as the web
// game's window.GameAuth in a-decade-apart/auth.js). Adds sendMagicLink(), which the web
// version has (auth.js sendMagicLink) but X's app does not need.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";

import { isAppleSignInAvailable, signInWithAppleViaSupabase } from "@/lib/supabase/apple-sign-in";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { deleteOwnAccount } from "@/lib/supabase/deleteAccount";
import { signInWithGoogleViaSupabase, signOutSupabase } from "@/lib/supabase/google-sign-in";
import { supabaseAuthRedirectUri } from "@/lib/supabase/oauth-session";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  supabaseConfigured: boolean;
  appleAvailable: boolean;
  signInWithApple: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendMagicLink: (email: string) => Promise<void>;
  verifyOtp: (email: string, code: string) => Promise<{ ok: boolean; reason?: string }>;
  signInWithEmailCode: (email: string, code: string) => Promise<{ ok: boolean; reason?: string }>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const supabaseConfigured = isSupabaseConfigured();

  useEffect(() => {
    void isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setLoading(false);
      return;
    }

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signInWithApple = useCallback(async () => {
    if (!supabaseConfigured) throw new Error("Supabase is not configured");
    const result = await signInWithAppleViaSupabase();
    if (!result.ok) {
      if (result.reason === "cancelled") return;
      throw new Error(result.reason ?? "Apple sign-in failed");
    }
  }, [supabaseConfigured]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabaseConfigured) throw new Error("Supabase is not configured");
    const result = await signInWithGoogleViaSupabase();
    if (!result.ok) {
      if (result.reason === "cancelled") return;
      throw new Error(result.reason ?? "Google sign-in failed");
    }
  }, [supabaseConfigured]);

  const sendMagicLink = useCallback(async (email: string) => {
    const supabase = getSupabase();
    if (!supabase) throw new Error("Supabase is not configured");
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      throw new Error("邮箱格式不对");
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: trimmed,
      options: { emailRedirectTo: supabaseAuthRedirectUri() },
    });
    if (error?.status === 429) {
      throw new Error("登录邮件发送过于频繁。请查看邮箱里的最新邮件，或稍后再试。");
    }
    if (error) throw error;
  }, []);

  const signInWithEmailCode = useCallback(
    async (email: string, code: string): Promise<{ ok: boolean; reason?: string }> => {
      const supabase = getSupabase();
      if (!supabase) return { ok: false, reason: "登录暂不可用（未配置 Supabase）" };
      const trimmedEmail = email.trim();
      const trimmedCode = code.trim().replace(/\D/g, "");
      if (!trimmedEmail) return { ok: false, reason: "请输入邮箱地址" };
      if (!/^\d{6,8}$/.test(trimmedCode)) return { ok: false, reason: "请输入 6-8 位数字验证码" };
      const { data, error } = await supabase.auth.verifyOtp({
        email: trimmedEmail,
        token: trimmedCode,
        type: "email",
      });
      if (data?.session) {
        setSession(data.session);
        return { ok: true };
      }
      return {
        ok: false,
        reason:
          error?.status === 429
            ? "验证码尝试过于频繁，请稍后再试。"
            : "验证码不正确或已失效，请检查最新邮件。",
      };
    },
    [],
  );

  const signOut = useCallback(async () => {
    await signOutSupabase();
    setSession(null);
  }, []);

  // 删号：先让服务端把 auth.users 那行连同存档、排行榜一起删掉，成功了再登出。
  // 顺序不能反——先登出就没 JWT 了，RPC 里的 auth.uid() 会变成 null，删不成。
  // RPC 抛错就直接往上传，让调用方把失败告诉用户，而不是静悄悄把人登出了事。
  const deleteAccount = useCallback(async () => {
    await deleteOwnAccount();
    await signOutSupabase();
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      supabaseConfigured,
      appleAvailable,
      signInWithApple,
      signInWithGoogle,
      sendMagicLink,
      verifyOtp: signInWithEmailCode,
      signInWithEmailCode,
      signOut,
      deleteAccount,
    }),
    [
      session,
      loading,
      supabaseConfigured,
      appleAvailable,
      signInWithApple,
      signInWithGoogle,
      sendMagicLink,
      signInWithEmailCode,
      signOut,
      deleteAccount,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
