import { Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchLeaderboard, fetchMyRank, type LeaderboardRow, type MyRankInfo } from '../auth/accountApi';
import { useAuth } from '../auth/AuthContext';
import { useGame } from '../game/GameContext';
import { learnedVocabCountAcrossBooks, totalXpAcrossBooks } from '../game/progress';
import { DAILY_GOAL, localDateStr, STREAK_FREEZE_MILESTONE } from '../game/streak';

export function GrowthPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { content, skillMax, state } = useGame();
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [myRank, setMyRank] = useState<MyRankInfo | null>(null);

  const totalXp = useMemo(() => (state ? totalXpAcrossBooks(state) : 0), [state]);

  useEffect(() => {
    let active = true;
    void Promise.all([fetchLeaderboard(15), fetchMyRank(totalXp)]).then(([lb, rank]) => {
      if (!active) return;
      setRows(lb);
      setMyRank(rank);
    });
    return () => {
      active = false;
    };
  }, [totalXp]);

  if (!state || !content) return null;

  const today = localDateStr();
  const dailyCount = state.dailyCorrectDate === today ? state.dailyCorrectCount || 0 : 0;
  const dailyPct = Math.min(100, Math.round((dailyCount / DAILY_GOAL) * 100));
  const isComplete = dailyCount >= DAILY_GOAL;
  const checkedInToday = state.lastStreakDate === today;
  const streak = state.streak || 0;
  const filledDots = streak > 0 && streak % STREAK_FREEZE_MILESTONE === 0 ? STREAK_FREEZE_MILESTONE : streak % STREAK_FREEZE_MILESTONE;

  return (
    <div className="page-wrap stack-md">
      <h1 className="page-title">
        Character Growth <span className="section-heading-zh">角色成长</span>
      </h1>

      {/* 6 色技能进度条（点击看该分类全部例句） */}
      <div className="stack-md">
        {Object.entries(content.skillMeta).map(([key, meta], i) => {
          const xp = state.skills[key] || 0;
          const max = skillMax[key] || 1;
          const pct = Math.min(100, Math.round((xp / max) * 100));
          const tone = i % 6;
          return (
            <button key={key} type="button" className="skill-item" onClick={() => navigate(`/category/${key}`)}>
              <div className="skill-label-row">
                <span className={`skill-icon-badge tone-${tone}-ring`}>{meta.icon}</span>
                <span style={{ flex: 1, fontSize: 16, fontWeight: 700 }}>
                  {meta.labelEn} <span className="section-heading-zh">{meta.label}</span>
                </span>
                <span className="muted" style={{ fontSize: 20, fontWeight: 700 }}>
                  ›
                </span>
              </div>
              <div className="progress-track" style={{ height: 9 }}>
                <div className={`progress-fill tone-${tone}-fill`} style={{ width: `${pct}%` }} />
              </div>
              <div className="muted" style={{ textAlign: 'right', fontSize: 13, fontWeight: 600 }}>
                {xp}/{max}
              </div>
            </button>
          );
        })}
      </div>

      {/* Total XP & Lines Learned */}
      <div>
        <div className="row-item">
          <span style={{ fontSize: 16, fontWeight: 600 }}>
            Total XP <span className="section-heading-zh">总经验值</span>
          </span>
          <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{totalXp}</span>
        </div>
        <div className="row-item">
          <span style={{ fontSize: 16, fontWeight: 600 }}>
            Lines Learned <span className="section-heading-zh">答对台词</span>
          </span>
          <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{learnedVocabCountAcrossBooks(state)}</span>
        </div>
      </div>

      {/* Daily Goal */}
      <div className={`card stack-sm ${isComplete ? 'card--correct' : ''}`}>
        <div className="inline-row" style={{ justifyContent: 'space-between' }}>
          <strong style={{ fontSize: 16 }}>
            🎯 Daily Goal <span className="section-heading-zh">今日目标</span>
          </strong>
          <span style={{ fontSize: 15, fontWeight: isComplete ? 800 : 600, color: isComplete ? 'var(--correct)' : 'var(--text-muted)' }}>
            {isComplete ? '✅ ' : ''}
            {Math.min(dailyCount, DAILY_GOAL)}/{DAILY_GOAL}
          </span>
        </div>
        <div className="progress-track" style={{ height: 9 }}>
          <div className="progress-fill" style={{ width: `${dailyPct}%` }} />
        </div>
      </div>

      {/* Streak + 7天方格 */}
      <div className="card card--gold stack-sm">
        <div className="inline-row" style={{ justifyContent: 'space-between' }}>
          <strong style={{ fontSize: 16 }}>
            🔥 Streak <span className="section-heading-zh">连续打卡</span>
          </strong>
          {state.streakFreezes > 0 ? <span className="pill pill--gold">🧊 x{state.streakFreezes}</span> : null}
        </div>
        <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--gold-deep)' }}>{streak} 天</div>
        {!checkedInToday ? <div className="muted">今天还没打卡，去主线答对一题吧</div> : null}
        <div className="streak-dots-row">
          {Array.from({ length: STREAK_FREEZE_MILESTONE }, (_, i) => (
            <div key={i} className={`streak-dot ${i < filledDots ? 'streak-dot--filled' : ''}`}>
              {i < filledDots ? '🔥' : ''}
            </div>
          ))}
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          再连续打卡 {STREAK_FREEZE_MILESTONE - filledDots} 天，获得一个 🧊 连胜保护
        </div>
      </div>

      {/* Review Queue 蓝框卡 */}
      <button type="button" className="card card--blue" style={{ width: '100%', textAlign: 'left' }} onClick={() => navigate('/review')}>
        <strong style={{ fontSize: 16 }}>
          🧳 待复习 <span className="section-heading-zh">Review Queue</span>
        </strong>
        <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--palette-1)', marginTop: 4 }}>{state.reviewQueue.length} 条</div>
      </button>

      {/* 排行榜 */}
      <div className="card stack-sm" style={{ marginTop: 6 }}>
        <div className="inline-row" style={{ justifyContent: 'space-between' }}>
          <strong className="inline-row">
            <Trophy size={18} /> 排行榜
          </strong>
          {myRank && myRank.totalPlayers > 0 ? (
            <span className="pill pill--gold">
              第 #{myRank.rank} / {myRank.totalPlayers} 名
            </span>
          ) : null}
        </div>
        {rows.length === 0 ? (
          <div className="muted">登录后自动参与排行榜，目前还没有上榜记录。</div>
        ) : (
          rows.map((r, i) => (
            <div key={r.user_id} className="row-item">
              <div className="inline-row">
                <span className="pill">{i + 1}</span>
                <strong>
                  {r.nickname}
                  {user?.id === r.user_id ? '（我）' : ''}
                </strong>
              </div>
              <span className="pill pill--accent">{r.total_xp} XP</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
