import { ArrowLeft, LogOut, Mail, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getShellKind } from '../bridge/native';

export function AccountPage() {
  const navigate = useNavigate();
  const { user, sendCode, verifyCode, signInApple, logout, removeAccount } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const shell = getShellKind();

  const onSendCode = async () => {
    setError(null);
    setBusy(true);
    try {
      await sendCode(email.trim());
      setStep('code');
    } catch (e) {
      setError(e instanceof Error ? e.message : '发送失败，请检查邮箱格式');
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
      setError(e instanceof Error ? e.message : '验证码不正确或已过期');
    } finally {
      setBusy(false);
    }
  };

  const onApple = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInApple();
      navigate('/more');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Apple 登录取消或失败');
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
            <h2 style={{ margin: 0, fontSize: 18 }}>邮箱验证码登录</h2>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              免密码，输入邮箱收取 6 位验证码即可自动创建或登录账号。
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
                <Mail size={16} /> {busy ? '发送中…' : '获取 6 位验证码'}
              </button>
            </div>
          ) : (
            <div className="stack-sm">
              <div className="muted">验证码已发送至 {email}（10 分钟内有效）</div>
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

          {shell === 'ios' ? (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void onApple()}>
              使用 Apple 账号登录
            </button>
          ) : null}

          {error ? <div className="pill pill--wrong">{error}</div> : null}
        </div>
      )}
    </div>
  );
}
