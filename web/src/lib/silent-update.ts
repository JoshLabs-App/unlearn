import { isNativeShell } from '../bridge/native';

export interface WebVersionPayload {
  schema: number;
  version: string;
  build: string;
  builtAt: string;
}

let installed = false;
let currentBuildId: string | null = null;

/**
 * Web 端静默无感热更（严禁弹窗/横幅）：
 * - 原生壳（iOS/Android）由 PackStore 接管，此处自动跳过；
 * - 正在播放音频、输入文字、打开弹窗或最近有交互时绝不强刷；
 * - 页面切入后台或失焦闲置 15 秒后静默刷新，保留当前路由。
 */
export function installSilentWebUpdater(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || installed || isNativeShell()) {
    return () => {};
  }
  installed = true;

  let pendingBuild: string | null = null;
  let lastInteractionAt = Date.now();
  let blurSince: number | null = null;
  let idleTimer: ReturnType<typeof setInterval> | undefined;

  const markActivity = () => {
    lastInteractionAt = Date.now();
  };

  const events = ['pointerdown', 'keydown', 'input', 'scroll', 'touchstart'] as const;
  for (const ev of events) document.addEventListener(ev, markActivity, { capture: true, passive: true });

  function isBusy(): boolean {
    const active = document.activeElement;
    if (active instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(active.tagName)) return true;
    for (const m of Array.from(document.querySelectorAll('audio, video'))) {
      const media = m as HTMLMediaElement;
      if (!media.paused && !media.ended) return true;
    }
    if (document.querySelector('[data-unlearn-modal="open"]')) return true;
    return Date.now() - lastInteractionAt < 5000;
  }

  function tryApply() {
    if (!pendingBuild) return;
    if (isBusy()) return;
    const isHidden = document.hidden;
    const isBlurredIdle = !document.hasFocus() && blurSince !== null && Date.now() - blurSince >= 15000;
    if (isHidden || isBlurredIdle) {
      pendingBuild = null;
      window.location.reload();
    }
  }

  async function checkVersion() {
    try {
      const res = await fetch(`/web-version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<WebVersionPayload>;
      if (data.schema !== 1 || typeof data.build !== 'string') return;
      if (currentBuildId === null) {
        currentBuildId = data.build;
        return;
      }
      if (data.build !== currentBuildId) {
        pendingBuild = data.build;
        tryApply();
      }
    } catch {
      /* offline or transient error: keep silent */
    }
  }

  const onVisibility = () => {
    if (document.hidden) {
      tryApply();
    } else {
      blurSince = null;
      void checkVersion();
    }
  };
  const onBlur = () => {
    blurSince = Date.now();
  };
  const onFocus = () => {
    blurSince = null;
    void checkVersion();
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);

  const bootTimer = setTimeout(() => void checkVersion(), 1500);
  const pollTimer = setInterval(() => void checkVersion(), 30 * 60 * 1000);
  idleTimer = setInterval(tryApply, 5000);

  return () => {
    installed = false;
    clearTimeout(bootTimer);
    clearInterval(pollTimer);
    if (idleTimer) clearInterval(idleTimer);
    for (const ev of events) document.removeEventListener(ev, markActivity, true);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('focus', onFocus);
  };
}
