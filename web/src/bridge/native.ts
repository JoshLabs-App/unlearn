/**
 * 别学英语（Unlearn English）· 唯一跨端桥接契约（Web ↔ iOS WKWebView ↔ Android WebView）
 * 与 docs/THIN-SHELL-CONTRACT.md 及 web/scripts/check-contracts.mjs 强一致。
 */

export type ShellKind = 'web' | 'ios' | 'android';

export interface NativeEventMap {
  'app.lifecycle': { state: 'foreground' | 'background' };
}

export const NATIVE_METHODS = [
  'auth.signInWithApple',
  'system.openExternal',
  'system.haptic',
  'system.checkUpdate',
] as const;

export type NativeMethod = (typeof NATIVE_METHODS)[number];

declare global {
  interface Window {
    __UNLEARN_SHELL__?: 'ios' | 'android';
    __UNLEARN_NATIVE_VERSION__?: string;
    webkit?: {
      messageHandlers?: {
        unlearnNative?: { postMessage: (msg: unknown) => void };
      };
    };
    __unlearnAndroid?: {
      invoke: (id: string, method: string, paramsJson: string) => void;
    };
    __unlearnNativeCallback?: (id: string, ok: boolean, payload: unknown) => void;
    __unlearnNativeEvent?: (name: string, payload: unknown) => void;
  }
}

export function getShellKind(): ShellKind {
  if (typeof window === 'undefined') return 'web';
  if (window.__UNLEARN_SHELL__ === 'ios') return 'ios';
  if (window.__UNLEARN_SHELL__ === 'android') return 'android';
  return 'web';
}

export function isNativeShell(): boolean {
  return getShellKind() !== 'web';
}

export function getNativeVersion(): string | null {
  if (typeof window === 'undefined') return null;
  return window.__UNLEARN_NATIVE_VERSION__ ?? null;
}

type PendingCall = {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

const pending = new Map<string, PendingCall>();
const eventListeners = new Map<string, Set<(payload: unknown) => void>>();
let seq = 0;

function ensureGlobalHooks() {
  if (typeof window === 'undefined') return;
  if (!window.__unlearnNativeCallback) {
    window.__unlearnNativeCallback = (id: string, ok: boolean, payload: unknown) => {
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      clearTimeout(entry.timer);
      if (ok) {
        entry.resolve(payload);
      } else {
        const msg = typeof payload === 'string' ? payload : JSON.stringify(payload ?? 'native_error');
        entry.reject(new Error(msg));
      }
    };
  }
  if (!window.__unlearnNativeEvent) {
    window.__unlearnNativeEvent = (name: string, payload: unknown) => {
      const set = eventListeners.get(name);
      if (!set) return;
      for (const fn of Array.from(set)) {
        try {
          fn(payload);
        } catch {
          /* ignore listener error */
        }
      }
    };
  }
}

ensureGlobalHooks();

export function invokeNative<T = unknown>(
  method: NativeMethod,
  params: Record<string, unknown> = {},
  timeoutMs = 20000,
): Promise<T> {
  ensureGlobalHooks();
  const shell = getShellKind();
  if (shell === 'web') {
    return Promise.reject(new Error(`native_unavailable:${method}`));
  }
  const id = `un_${Date.now()}_${++seq}`;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`native_timeout:${method}`));
    }, timeoutMs);

    pending.set(id, {
      resolve: (v) => resolve(v as T),
      reject,
      timer,
    });

    try {
      if (shell === 'ios' && window.webkit?.messageHandlers?.unlearnNative) {
        window.webkit.messageHandlers.unlearnNative.postMessage({ id, method, params });
      } else if (shell === 'android' && window.__unlearnAndroid) {
        window.__unlearnAndroid.invoke(id, method, JSON.stringify(params));
      } else {
        clearTimeout(timer);
        pending.delete(id);
        reject(new Error(`native_bridge_missing:${shell}`));
      }
    } catch (e) {
      clearTimeout(timer);
      pending.delete(id);
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

export function onNativeEvent<K extends keyof NativeEventMap>(
  name: K,
  listener: (payload: NativeEventMap[K]) => void,
): () => void {
  ensureGlobalHooks();
  let set = eventListeners.get(name);
  if (!set) {
    set = new Set();
    eventListeners.set(name, set);
  }
  const wrapped = listener as (payload: unknown) => void;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
  };
}

export function triggerHaptic(style: 'light' | 'medium' | 'selection' | 'success' | 'error' = 'light') {
  if (isNativeShell()) {
    void invokeNative('system.haptic', { style }, 1500).catch(() => {});
  } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(style === 'error' ? [18, 30, 18] : style === 'medium' ? 14 : 8);
    } catch {
      /* ignore */
    }
  }
}

export function openExternalUrl(url: string) {
  if (isNativeShell()) {
    void invokeNative('system.openExternal', { url }, 3000).catch(() => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
