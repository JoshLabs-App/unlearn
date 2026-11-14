// 账号登录 + 云端存档同步。复用 josh-apps 共享 Supabase 项目
// （AskBible / JoshMoney / Selah 同一个后端），只加了 english_game_saves 一张表。
// 用普通 <script> 加载（不是 type="module"），跟 content/*.js、main.js 保持同一套
// 全局脚本约定；Supabase SDK 用动态 import() 懒加载，避免整站改成 ES module。
//
// 离线优先：没登录/没网时，window.GameAuth 的方法直接空转，不阻塞本地存档，
// ready 无论成功失败都会 resolve（不会让游戏卡在"等云端"上）。
(function () {
  const SUPABASE_URL = "https://tgobadhdylarhssudplc.supabase.co";
  const SUPABASE_ANON_KEY =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRnb2JhZGhkeWxhcmhzc3VkcGxjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEyMTMwMDAsImV4cCI6MjA5Njc4OTAwMH0.5EqC5hJFmydZaVBmpXJk1ddJNGX_fY2hN83k5IzAO3I";
  const TABLE = "english_game_saves";
  const PUSH_DEBOUNCE_MS = 1200;
  // 排行榜走独立的小表，只装"昵称+总分"，跟 english_game_saves（含复习队列等
  // 更细的学习数据）分开——那张表按单用户设计的 RLS 不开放跨用户读，这张表
  // 反过来：谁都能 SELECT，但只能 upsert 自己那一行（auth.uid() = user_id）。
  const LEADERBOARD_TABLE = "english_game_leaderboard";
  const LEADERBOARD_PUSH_DEBOUNCE_MS = 1500;

  let clientPromise = null;
  function getClient() {
    if (!clientPromise) {
      clientPromise = import("https://esm.sh/@supabase/supabase-js@2").then(({ createClient }) =>
        createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
      );
    }
    return clientPromise;
  }

  let currentUser = null;
  let readyDone = false;
  let resolveReady;
  const readyPromise = new Promise((resolve) => {
    resolveReady = resolve;
  });
  const authChangeHandlers = [];

  function settleReady(user) {
    currentUser = user;
    if (!readyDone) {
      readyDone = true;
      resolveReady(user);
    }
    authChangeHandlers.forEach((fn) => fn(user));
  }

  getClient()
    .then((supabase) => {
      supabase.auth.onAuthStateChange((_event, session) => {
        settleReady(session?.user ?? null);
      });
    })
    .catch(() => settleReady(null)); // 加载失败（离线/被拦截）：当作未登录，不卡游戏

  function currentPageUrl() {
    return window.location.origin + window.location.pathname;
  }

  async function pushSaveNow(state) {
    if (!currentUser) return;
    const supabase = await getClient();
    await supabase.from(TABLE).upsert({
      user_id: currentUser.id,
      state,
      updated_at: new Date().toISOString()
    });
  }

  let pushTimer = null;
  function pushSaveDebounced(state) {
    if (!currentUser) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushSaveNow(state), PUSH_DEBOUNCE_MS);
  }

  async function pullSave() {
    if (!currentUser) return null;
    const supabase = await getClient();
    const { data, error } = await supabase
      .from(TABLE)
      .select("state")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    if (error || !data) return null;
    return data.state;
  }

  async function pushLeaderboardNow(entry) {
    if (!currentUser) return;
    const supabase = await getClient();
    await supabase.from(LEADERBOARD_TABLE).upsert({
      user_id: currentUser.id,
      nickname: entry.nickname,
      total_xp: entry.totalXp,
      updated_at: new Date().toISOString()
    });
  }

  let leaderboardPushTimer = null;
  function pushLeaderboardDebounced(entry) {
    if (!currentUser) return;
    clearTimeout(leaderboardPushTimer);
    leaderboardPushTimer = setTimeout(() => pushLeaderboardNow(entry), LEADERBOARD_PUSH_DEBOUNCE_MS);
  }

  // 公开榜单，不需要登录也能查——用来在首页展示前 N 名，未登录用户看得到榜但不上榜。
  async function fetchLeaderboard(limit) {
    const supabase = await getClient();
    const { data, error } = await supabase
      .from(LEADERBOARD_TABLE)
      .select("user_id, nickname, total_xp")
      .order("total_xp", { ascending: false })
      .limit(limit || 10);
    if (error) return [];
    return data || [];
  }

  window.GameAuth = {
    // 首次会话检查的结果（登录用户或 null），页面刚打开时用它决定要不要拉云端存档。
    ready: readyPromise,
    onAuthChange(fn) {
      authChangeHandlers.push(fn);
    },
    getUser() {
      return currentUser;
    },
    async sendMagicLink(email) {
      const supabase = await getClient();
      const trimmed = (email || "").trim();
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: { emailRedirectTo: currentPageUrl() }
      });
      if (error) {
        if (error.status === 429) {
          const err = new Error("登录邮件发送过于频繁。请查看邮箱里的最新邮件，或稍后再试。");
          err.status = 429;
          throw err;
        }
        throw error;
      }
    },
    async verifyOtp(email, token) {
      const supabase = await getClient();
      const trimmedEmail = (email || "").trim();
      const trimmedToken = (token || "").trim();
      const { data, error } = await supabase.auth.verifyOtp({
        email: trimmedEmail,
        token: trimmedToken,
        type: "email"
      });
      if (error) {
        if (error.status === 429) {
          const err = new Error("验证码尝试过于频繁，请稍后再试。");
          err.status = 429;
          throw err;
        }
        const err = new Error("验证码不正确或已失效，请检查最新邮件。");
        err.status = error.status;
        throw err;
      }
      if (!data?.session) {
        throw new Error("验证码不正确或已失效，请检查最新邮件。");
      }
      return data;
    },
    async signInWithEmailCode(email, code) {
      return this.verifyOtp(email, code);
    },
    async signInWithGoogle() {
      const supabase = await getClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: currentPageUrl() }
      });
      if (error) throw error;
    },
    async signInWithApple() {
      const supabase = await getClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "apple",
        options: { redirectTo: currentPageUrl() }
      });
      if (error) throw error;
    },
    async signOut() {
      const supabase = await getClient();
      await supabase.auth.signOut();
    },
    // 删除账号：跟 app 端走同一个 delete_own_account RPC（security definer，只认
    // auth.uid()，删自己那一行）。网页拿的也是 anon key，删 auth.users 同样要
    // service_role，所以不能在前端直接删。先删云端再登出——顺序反了就没 JWT 了，
    // RPC 里的 auth.uid() 会变 null。
    async deleteAccount() {
      const supabase = await getClient();
      const { error } = await supabase.rpc("delete_own_account");
      if (error) throw error;
      await supabase.auth.signOut();
    },
    pushSave: pushSaveDebounced,
    pullSave,
    pushLeaderboard: pushLeaderboardDebounced,
    fetchLeaderboard
  };
})();
