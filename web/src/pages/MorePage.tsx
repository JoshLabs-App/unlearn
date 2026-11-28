import { ChevronRight, RefreshCw, Trash2, User } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getNativeVersion, getShellKind, invokeNative, isNativeShell } from '../bridge/native';
import { useGame } from '../game/GameContext';

export function MorePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { state, hideZh, toggleZh, setPlayerName, resetGame } = useGame();
  const [nameInput, setNameInput] = useState(state?.playerName || '');
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!state) return null;

  const shell = getShellKind();
  const nativeVer = getNativeVersion();

  const checkManualUpdate = async () => {
    setUpdateMsg('正在检查…');
    try {
      if (isNativeShell()) {
        const res = await invokeNative<{ bundleId?: string; nativeVersion?: string }>('system.checkUpdate');
        setUpdateMsg(`当前资源包：${res.bundleId || '内置'}（壳 v${res.nativeVersion || nativeVer || '2.0.0'}）`);
      } else {
        const res = await fetch(`/web-version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { version?: string; build?: string };
          setUpdateMsg(`已是最新版本 v${data.version || '2.0.0'}（${(data.build || '').slice(-8)}）`);
        } else {
          setUpdateMsg('当前处于离线模式');
        }
      }
    } catch {
      setUpdateMsg('检查失败，请稍后重试');
    }
  };

  return (
    <div className="page-wrap stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">更多</h1>
          <p className="page-subtitle">账号同步、偏好设置与版本信息</p>
        </div>
      </div>

      {/* 账号卡片 */}
      <button type="button" className="card row-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => navigate('/account')}>
        <div className="inline-row">
          <User size={20} />
          <div>
            <div style={{ fontWeight: 800 }}>{user ? user.email : '登录账号，多端同步进度'}</div>
            <div className="muted">{user ? '云端存档已自动开启（Cloudflare D1）' : '免费使用 · 邮箱验证码 10 秒登录'}</div>
          </div>
        </div>
        <ChevronRight size={18} />
      </button>

      {/* 昵称设置 */}
      <div className="card stack-sm">
        <div style={{ fontWeight: 800 }}>玩家昵称（用于排行榜展示）</div>
        <div className="inline-row">
          <input
            className="input"
            value={nameInput}
            maxLength={20}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="输入昵称"
          />
          <button type="button" className="btn-secondary" onClick={() => setPlayerName(nameInput)}>
            保存
          </button>
        </div>
      </div>

      {/* 学习偏好 */}
      <div className="card">
        <div className="row-item">
          <div>
            <div style={{ fontWeight: 800 }}>默认隐藏中文翻译</div>
            <div className="muted">沉浸模式下先听/读英文，答对后再揭示中文</div>
          </div>
          <button type="button" className="btn-secondary" onClick={toggleZh}>
            {hideZh ? '已开启' : '已关闭'}
          </button>
        </div>

        <div className="row-item">
          <div>
            <div style={{ fontWeight: 800 }}>运行环境与版本</div>
            <div className="muted">
              {shell === 'ios' ? 'iOS 原生轻壳' : shell === 'android' ? 'Android 原生轻壳' : 'Web / PWA 静态内核'} · v2.0.0
            </div>
            {updateMsg ? <div className="muted">{updateMsg}</div> : null}
          </div>
          <button type="button" className="btn-secondary" onClick={() => void checkManualUpdate()}>
            <RefreshCw size={15} /> 检查更新
          </button>
        </div>
      </div>

      {/* 关于与联系 */}
      <div className="card stack-sm">
        <div style={{ fontWeight: 800 }}>关于别学英语</div>
        <div className="muted">
          基于 Krashen 可理解输入与大量阅读理论打造的剧情化英语习得应用。免费使用，联系我们：hello@joshlabs.app
        </div>
      </div>

      {/* 重置本地进度 */}
      <div className="card stack-sm">
        {!confirmReset ? (
          <button type="button" className="btn-danger" onClick={() => setConfirmReset(true)}>
            <Trash2 size={15} /> 重置本地学习进度
          </button>
        ) : (
          <div className="stack-sm">
            <div style={{ fontWeight: 700 }}>确认清空当前设备的全部剧情进度和复习队列？</div>
            <div className="inline-row">
              <button
                type="button"
                className="btn-danger"
                onClick={() => {
                  resetGame();
                  setConfirmReset(false);
                }}
              >
                确认重置
              </button>
              <button type="button" className="btn-secondary" onClick={() => setConfirmReset(false)}>
                取消
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
