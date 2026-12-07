import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getNativeVersion, invokeNative, isNativeShell } from '../bridge/native';
import { ACHIEVEMENTS } from '../game/achievements';
import { useGame } from '../game/GameContext';
import { computePlayerLevel, totalXpAcrossBooks } from '../game/progress';

export function MorePage() {
  const navigate = useNavigate();
  const { user, loading, logout, removeAccount } = useAuth();
  const { state, resetGame, hideZh, toggleZh, setPlayerName } = useGame();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(state?.playerName ?? '');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!editingName) setNameInput(state?.playerName ?? '');
  }, [state?.playerName, editingName]);

  if (!state) return null;

  const unlocked = new Set(state.unlockedAchievements ?? []);
  const totalXp = totalXpAcrossBooks(state);
  const playerLevel = computePlayerLevel(totalXp);

  const saveName = () => {
    setPlayerName(nameInput);
    setEditingName(false);
  };

  const checkManualUpdate = async () => {
    setUpdateMsg('正在检查…');
    try {
      if (isNativeShell()) {
        const res = await invokeNative<{ bundleId?: string; nativeVersion?: string }>('system.checkUpdate');
        setUpdateMsg(`资源包 ${res.bundleId || '内置'} · 轻壳 v${res.nativeVersion || getNativeVersion() || '2.0.0'}`);
      } else {
        const res = await fetch(`/web-version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { version?: string; build?: string };
          setUpdateMsg(`已是最新 v${data.version || '2.0.0'}（${(data.build || '').slice(-8)}）`);
        }
      }
    } catch {
      setUpdateMsg('检查失败，请稍后重试');
    }
  };

  return (
    <div className="page-wrap">
      <h2 className="section-heading" style={{ marginTop: 4 }}>
        账号
      </h2>
      <div className="card stack-sm">
        <div className="inline-row" style={{ gap: 12 }}>
          <div className="avatar-level-badge">
            <span>⭐</span>
            <span>Lv.{playerLevel.level}</span>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            {editingName ? (
              <div className="inline-row">
                <input
                  className="input"
                  style={{ padding: '6px 10px' }}
                  value={nameInput}
                  maxLength={20}
                  onChange={(e) => setNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveName();
                  }}
                  autoFocus
                />
                <button type="button" className="btn-secondary" onClick={saveName}>
                  ✓
                </button>
                <button type="button" className="btn-ghost" onClick={() => setEditingName(false)}>
                  ✕
                </button>
              </div>
            ) : (
              <button type="button" className="inline-row" onClick={() => setEditingName(true)}>
                <span style={{ fontSize: 18, fontWeight: 800 }}>{state.playerName || '…'}</span>
                <span>✏️</span>
              </button>
            )}
            {loading ? (
              <div className="muted">加载中…</div>
            ) : user ? (
              <div style={{ fontSize: 15, fontWeight: 700 }}>{user.email}</div>
            ) : (
              <div className="muted">登录后进度可跨设备同步</div>
            )}
          </div>
        </div>

        {/* 彩色等级经验条 */}
        <div className="stack-sm" style={{ gap: 5 }}>
          <div className="progress-track" style={{ height: 7 }}>
            <div className="progress-fill progress-fill--level" style={{ width: `${playerLevel.pct}%` }} />
          </div>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold-deep)' }}>
            {playerLevel.xpIntoLevel}/{playerLevel.xpForNext} XP
            <span className="muted" style={{ fontWeight: 600 }}>
              {'  ·  还差 '}
              {playerLevel.xpForNext - playerLevel.xpIntoLevel} 升到 Lv.{playerLevel.level + 1}
            </span>
          </div>
        </div>

        {loading ? null : user ? (
          <>
            <button type="button" className="btn-surface" onClick={() => void logout()}>
              退出登录
            </button>
            {!confirmDelete ? (
              <button type="button" className="btn-danger-text" onClick={() => setConfirmDelete(true)}>
                删除账号
              </button>
            ) : (
              <div className="stack-sm">
                <div className="muted">删除后云端进度和排行榜成绩将永久清除，无法恢复。</div>
                <div className="inline-row">
                  <button
                    type="button"
                    className="btn-danger-outline"
                    onClick={async () => {
                      await removeAccount();
                      resetGame();
                      setConfirmDelete(false);
                    }}
                  >
                    确认永久删除
                  </button>
                  <button type="button" className="btn-surface" onClick={() => setConfirmDelete(false)}>
                    取消
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <button type="button" className="btn-primary" onClick={() => navigate('/account')}>
            登录账号
          </button>
        )}
      </div>

      <h2 className="section-heading">显示设置</h2>
      <div className="card">
        <button type="button" className="row-item" style={{ width: '100%' }} onClick={toggleZh}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>对话中文翻译</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent)' }}>{hideZh ? '隐藏' : '显示'}</span>
        </button>
        <div className="row-item">
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>检查更新</div>
            {updateMsg ? <div className="muted">{updateMsg}</div> : null}
          </div>
          <button type="button" className="btn-secondary" onClick={() => void checkManualUpdate()}>
            <RefreshCw size={14} /> v2.0.0
          </button>
        </div>
        {!isNativeShell() ? (
          <div className="row-item">
            <div style={{ fontSize: 15, fontWeight: 600 }}>下载 App</div>
            <div className="inline-row">
              <a className="btn-secondary" href="https://apps.apple.com/app/id6808794026" target="_blank" rel="noreferrer">
                iPhone
              </a>
              <a className="btn-secondary" href="https://unlearn-media.joshlabs.app/releases/android/unlearn-latest.apk" download>
                Android
              </a>
            </div>
          </div>
        ) : null}
      </div>

      <h2 className="section-heading">
        🏆 成就墙 <span className="section-heading-zh">{unlocked.size}/{ACHIEVEMENTS.length}</span>
      </h2>
      <div className="achieve-grid">
        {ACHIEVEMENTS.map((a) => {
          const done = unlocked.has(a.id);
          return (
            <div key={a.id} className={`achieve-card ${done ? 'achieve-card--done' : ''}`}>
              <div className={`achieve-icon-badge ${done ? 'achieve-icon-badge--done' : ''}`}>{done ? a.icon : '🔒'}</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: done ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {a.title}
              </div>
              <div className="muted" style={{ fontSize: 11, lineHeight: 1.4 }}>
                {a.desc}
              </div>
            </div>
          );
        })}
      </div>

      <div className="stack-sm" style={{ marginTop: 22 }}>
        <button type="button" className="entry-card" onClick={() => navigate('/about')}>
          <span style={{ fontSize: 24 }}>💡</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>为什么做「游戏化学英语」</div>
            <div className="muted" style={{ fontSize: 12 }}>
              我们的理念，和这个 App 想解决的问题
            </div>
          </div>
          <span style={{ fontSize: 22, color: 'var(--accent)', fontWeight: 700 }}>›</span>
        </button>
      </div>

      <div style={{ marginTop: 22 }}>
        {!confirmReset ? (
          <button type="button" className="btn-danger-outline" onClick={() => setConfirmReset(true)}>
            重新开始游戏
          </button>
        ) : (
          <div className="card stack-sm">
            <div style={{ fontWeight: 700 }}>确定清空这台设备上的全部学习进度？</div>
            <div className="inline-row">
              <button
                type="button"
                className="btn-danger-outline"
                onClick={() => {
                  resetGame();
                  setConfirmReset(false);
                }}
              >
                确定重置
              </button>
              <button type="button" className="btn-surface" onClick={() => setConfirmReset(false)}>
                取消
              </button>
            </div>
          </div>
        )}
        <div className="muted" style={{ textAlign: 'center', fontSize: 12, marginTop: 6 }}>
          只清空这台设备上的进度，不会删除账号
        </div>
      </div>
    </div>
  );
}
