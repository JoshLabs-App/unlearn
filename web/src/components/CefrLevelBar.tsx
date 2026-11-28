import { useMemo } from 'react';
import { useGame } from '../game/GameContext';
import { computeLevelProgress, computeVocabStats } from '../game/progress';

export function CefrLevelBar() {
  const { state, content } = useGame();

  const stats = useMemo(() => {
    if (!state || !content) return null;
    const vocab = computeVocabStats(content, state.sceneIndex, state);
    const level = computeLevelProgress(vocab.mastered);
    return { vocab, level };
  }, [state, content]);

  if (!stats) return null;
  const pct = Math.min(100, Math.max(2, stats.level.globalPct));

  return (
    <div className="card cefr-card">
      <div className="cefr-head">
        <div>
          <span className="pill pill--accent">CEFR {stats.level.level}</span>
        </div>
        <div style={{ fontSize: 13, fontWeight: 700 }}>
          已掌握 {stats.vocab.mastered} 词 · 接触 {stats.vocab.encountered} 词
        </div>
      </div>
      <div className="cefr-bar-track">
        <div className="cefr-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="cefr-meta">
        <span>诚实统计：仅计入语境复现 ≥5 次且亲口产出/确认的词元</span>
        <span>目标 {stats.level.target} 词</span>
      </div>
    </div>
  );
}
