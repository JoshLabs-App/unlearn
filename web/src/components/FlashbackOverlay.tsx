import { useMemo, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { playLine, playWord } from '../game/audio';
import { getWordDict } from '../game/contentStore';
import { useGame } from '../game/GameContext';
import { buildFlashbackChoiceOptions, shouldUseBuildMode } from '../game/review';

export function FlashbackOverlay() {
  const { flashback, content, answerFlashback, closeFlashback } = useGame();
  const [typed, setTyped] = useState('');

  const item = flashback?.queue[0] ?? null;
  const isFinalSpell = item ? shouldUseBuildMode(item) : false;

  const options = useMemo(() => {
    if (!item || !content || isFinalSpell) return [];
    const wordPool = Object.keys(getWordDict());
    return buildFlashbackChoiceOptions(item, content, wordPool);
  }, [item, content, isFinalSpell]);

  if (!flashback || !item) return null;

  const submitSpell = () => {
    if (!typed.trim() || flashback.feedback) return;
    answerFlashback(typed.trim());
    setTyped('');
  };

  return (
    <div className="modal-backdrop" data-unlearn-modal="open">
      <div className="modal-card stack-md">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div className="inline-row">
            <span className="pill pill--gold">{flashback.label}</span>
            <span className="muted">剩余 {flashback.queue.length} 题</span>
          </div>
          <button type="button" className="btn-ghost" aria-label="关闭闪回" onClick={closeFlashback}>
            <X size={18} />
          </button>
        </div>

        <div className="stack-sm">
          {item.npcEn ? (
            <div className="card" style={{ padding: 12 }}>
              <div className="muted">对方说：</div>
              <div style={{ fontWeight: 700 }}>{item.npcEn}</div>
              {item.npcZh ? <div className="muted">{item.npcZh}</div> : null}
            </div>
          ) : null}

          <div style={{ fontSize: 18, fontWeight: 800 }}>
            {isFinalSpell ? '最终确认：请拼写出对应英文' : '选出对应的英文表达'}
          </div>
          <div style={{ fontSize: 16 }}>{item.zh}</div>
          {item.sentence && item.kind === 'word' ? (
            <div className="muted">原句语境：{item.sentence}</div>
          ) : null}
        </div>

        {isFinalSpell ? (
          <div className="stack-sm">
            <input
              className="input"
              placeholder="输入英文句子..."
              value={typed}
              disabled={!!flashback.feedback}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitSpell();
              }}
              autoFocus
            />
            <button type="button" className="btn-primary" disabled={!typed.trim() || !!flashback.feedback} onClick={submitSpell}>
              确认提交
            </button>
          </div>
        ) : (
          <div className="choices-stack">
            {options.map((opt: string) => {
              const isRight = flashback.feedback && opt.toLowerCase() === item.en.toLowerCase();
              return (
                <button
                  key={opt}
                  type="button"
                  className={`choice-btn ${isRight ? 'choice-btn--correct' : ''}`}
                  disabled={!!flashback.feedback}
                  onClick={() => answerFlashback(opt)}
                >
                  <span className="choice-en">{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {flashback.feedback ? (
          <div className={`feedback-banner ${flashback.feedback.correct ? 'feedback-banner--ok' : 'feedback-banner--err'}`}>
            <div className="inline-row" style={{ justifyContent: 'space-between' }}>
              <strong>
                {flashback.feedback.correct
                  ? `答对了！+${flashback.feedback.xpAwarded} XP${flashback.feedback.heartGained ? ' · 恢复 1 颗心' : ''}`
                  : `正确答案：${flashback.feedback.answerEn}`}
              </strong>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => (item.kind === 'word' ? void playWord(item.en) : void playLine(item.en))}
              >
                <Volume2 size={16} />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
