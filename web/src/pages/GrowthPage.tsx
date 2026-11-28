import { Award, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchLeaderboard, fetchMyRank, type LeaderboardRow, type MyRankInfo } from '../auth/accountApi';
import { useAuth } from '../auth/AuthContext';
import { CefrLevelBar } from '../components/CefrLevelBar';
import { ACHIEVEMENTS } from '../game/achievements';
import { useGame } from '../game/GameContext';
import { computePlayerLevel, totalXpAcrossBooks } from '../game/progress';

export function GrowthPage() {
  const { user } = useAuth();
  const { state, content, skillMax } = useGame();
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [myRank, setMyRank] = useState<MyRankInfo | null>(null);

  const totalXp = useMemo(() => (state ? totalXpAcrossBooks(state) : 0), [state]);
  const levelInfo = useMemo(() => computePlayerLevel(totalXp), [totalXp]);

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

  const unlockedSet = new Set(state.unlockedAchievements);

  return (
    <div className="page-wrap stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">角色成长</h1>
          <p className="page-subtitle">
            {state.playerName || '故事旅人'} · Lv.{levelInfo.level} · 累计 {totalXp} XP
          </p>
        </div>
        <span className="pill pill--gold">最高连击 {state.allTimeBestCombo}</span>
      </div>

      <CefrLevelBar />

      {/* 技能熟练度 */}
      <div className="card">
        <div style={{ fontWeight: 800, marginBottom: 8 }}>当前书技能维度</div>
        {Object.entries(content.skillMeta).map(([key, meta]) => {
          const cur = state.skills[key] || 0;
          const max = Math.max(10, skillMax[key] || 100);
          const pct = Math.min(100, Math.round((cur / max) * 100));
          return (
            <div key={key} className="skill-row">
              <div className="skill-head">
                <span>
                  {meta.icon} {meta.label} <span className="muted">({meta.labelEn})</span>
                </span>
                <span>{cur} XP</span>
              </div>
              <div className="skill-track">
                <div className="skill-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* 成就墙 */}
      <div className="card stack-sm">
        <div className="inline-row" style={{ fontWeight: 800 }}>
          <Award size={18} /> 成就徽章（{unlockedSet.size} / {ACHIEVEMENTS.length}）
        </div>
        {ACHIEVEMENTS.map((a) => {
          const ok = unlockedSet.has(a.id);
          return (
            <div key={a.id} className="row-item" style={{ opacity: ok ? 1 : 0.45 }}>
              <div>
                <div style={{ fontWeight: 800 }}>
                  {a.icon} {a.title}
                </div>
                <div className="muted">{a.desc}</div>
              </div>
              <span className={`pill ${ok ? 'pill--accent' : ''}`}>{ok ? '已解锁' : '未解锁'}</span>
            </div>
          );
        })}
      </div>

      {/* 公开排行榜 */}
      <div className="card stack-sm">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div className="inline-row" style={{ fontWeight: 800 }}>
            <Trophy size={18} /> 剧情旅人榜
          </div>
          {myRank && myRank.totalPlayers > 0 ? (
            <span className="pill pill--gold">
              当前排名 #{myRank.rank} / {myRank.totalPlayers}
            </span>
          ) : null}
        </div>
        {rows.length === 0 ? (
          <div className="muted">登录后自动参与公开排行榜，目前还没有上榜记录。</div>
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
