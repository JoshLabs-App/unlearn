import { ArrowLeft, LogOut, Mail, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

function formatAuthError(raw: string, fallback: string): string {
  switch (raw) {
    case 'invalid_email':
      return '邮箱格式不正确，请检查后重试';
    case 'email_send_failed':
      return '登录邮件发送失败，请稍后重试';
    case 'code_expired':
      return '验证码已过期，请重新发送登录邮件';
    case 'code_mismatch':
      return '验证码不正确，请重新输入';
    case 'too_many_attempts':
      return '尝试次数过多，请重新发送登录邮件';
    case 'invalid_input':
      return '请输入有效的邮箱和 6 位数字验证码';
    default:
      if (raw === 'network_error' || raw.includes('Failed to fetch') || raw.startsWith('http_5')) {
        return '网络或服务暂时异常，请稍后重试';
      }
      return fallback;
  }
}

export function AccountPage() {
  const navigate = useNavigate();
  const { user, sendCode, pollLink, verifyCode, logout, removeAccount } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [link, setLink] = useState<{ pendingId: string; pick: number } | null>(null);
  const [linkExpired, setLinkExpired] = useState(false);

  // 邮件里点「确认登录」并点对数字后，这里每 2 秒问一次，确认了自动登进
  useEffect(() => {
    if (!link || step !== 'code') return;
    let stopped = false;
    const timer = setInterval(() => {
      void pollLink(link.pendingId).then((r) => {
        if (stopped) return;
        if (r === 'ok') {
          stopped = true;
          clearInterval(timer);
          navigate('/more');
        } else if (r === 'expired') {
          stopped = true;
          clearInterval(timer);
          setLinkExpired(true);
        }
      });
    }, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [link, step, pollLink, navigate]);


  const onSendCode = async () => {
    setError(null);
    setBusy(true);
    try {
      const started = await sendCode(email.trim());
      setLink(started.pendingId && started.pick ? { pendingId: started.pendingId, pick: started.pick } : null);
      setLinkExpired(false);
      setStep('code');
    } catch (e) {
      setError(formatAuthError(e instanceof Error ? e.message : '', '发送失败，请检查邮箱格式'));
    } finally {
      setBusy(false);
    }
  };

  const onVerify = async () => {
    setError(null);
    setBusy(true);
    try {
      await verifyCode(email.trim(), code.trim());
      navigate('/more');
    } catch (e) {
      setError(formatAuthError(e instanceof Error ? e.message : '', '验证码不正确或已过期'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-wrap stack-md">
      <div className="page-header">
        <button type="button" className="btn-ghost" onClick={() => navigate(-1)}>
          <ArrowLeft size={20} /> 返回
        </button>
        <h1 className="page-title" style={{ fontSize: 20 }}>
          账号与云同步
        </h1>
        <span style={{ width: 56 }} />
      </div>

      {user ? (
        <div className="card stack-md">
          <div>
            <div className="muted">当前已登录</div>
            <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{user.email}</div>
          </div>
          <div className="pill pill--accent">多端进度、复习队列与排行榜已实时同步</div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              void logout();
            }}
          >
            <LogOut size={16} /> 退出登录
          </button>

          {!confirmDelete ? (
            <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>
              <ShieldAlert size={16} /> 永久删除账号与云端数据
            </button>
          ) : (
            <div className="stack-sm">
              <div style={{ fontWeight: 700 }}>删除后云端存档和排行榜记录将不可恢复，确定继续？</div>
              <div className="inline-row">
                <button
                  type="button"
                  className="btn-danger"
                  onClick={async () => {
                    await removeAccount();
                    setConfirmDelete(false);
                    navigate('/more');
                  }}
                >
                  确认永久删除
                </button>
                <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(false)}>
                  取消
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="card stack-md">
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>邮箱登录</h2>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              不用设密码，在邮件里点确认就能登录。
            </p>
          </div>

          {step === 'email' ? (
            <div className="stack-sm">
              <input
                className="input"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button type="button" className="btn-primary" disabled={busy || !email.includes('@')} onClick={() => void onSendCode()}>
                <Mail size={16} /> {busy ? '发送中…' : '发送登录邮件'}
              </button>
            </div>
          ) : (
            <div className="stack-sm">
              <div className="muted">登录邮件已发到 {email}</div>
              {link && !linkExpired ? (
                <div style={{ textAlign: 'center', padding: '8px 0' }}>
                  <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1 }} data-testid="email-link-pick">
                    {link.pick}
                  </div>
                  <div className="muted" style={{ marginTop: 6 }}>
                    在邮件里点「确认登录」，再点这个数字
                  </div>
                </div>
              ) : null}
              {linkExpired ? <div className="muted">确认链接已失效，请输入验证码或重发</div> : null}
              <div className="muted">或者输入邮件里的 6 位验证码：</div>
              <input
                className="input"
                inputMode="numeric"
                maxLength={6}
                placeholder="输入 6 位数字验证码"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button type="button" className="btn-primary" disabled={busy || code.length !== 6} onClick={() => void onVerify()}>
                {busy ? '验证中…' : '确认登录'}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setStep('email')}>
                更换邮箱或重新发送
              </button>
            </div>
          )}

          {error ? <div className="pill pill--wrong">{error}</div> : null}
        </div>
      )}
    </div>
  );
}
