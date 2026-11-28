import { Volume2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { WordPopup, type ActiveWordLookup } from '../components/WordPopup';
import { WordText } from '../components/WordText';
import { playLine, playWord } from '../game/audio';
import { useGame } from '../game/GameContext';
import { buildHistory, type HistoryEntry } from '../game/history';

export function HistoryPage() {
  const { state, content, queueWordForReview } = useGame();
  const [activeWord, setActiveWord] = useState<ActiveWordLookup | null>(null);

  const entries = useMemo(() => {
    if (!state || !content) return [] as HistoryEntry[];
    return buildHistory(content, state.sceneIndex, state.nodeId).reverse();
  }, [state, content]);

  if (!state || !content) return null;

  const onWordPress = (word: string, meaning: string, sentence: string) => {
    void playWord(word);
    queueWordForReview(word, meaning, sentence);
    setActiveWord({ word, meaning, sentence });
  };

  return (
    <div className="page-wrap stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">全部对话</h1>
          <p className="page-subtitle">已走过的 {entries.length} 组对话记录，点击任意句听原声</p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700 }}>还没有已完成的对话</div>
          <div className="muted" style={{ marginTop: 6 }}>
            从首页开始第一幕，走过的每一句台词都会自动沉淀在这里。
          </div>
        </div>
      ) : (
        entries.slice(0, 60).map((entry, idx) => (
          <div key={`${entry.sceneId}-${idx}`} className="card stack-sm">
            <div className="muted" style={{ fontSize: 12 }}>
              第 {entry.sceneIndex + 1} 幕 · {entry.sceneTitle}
            </div>
            <div className="row-item">
              <div style={{ flex: 1 }}>
                <div className="muted" style={{ fontSize: 11 }}>
                  {entry.avatar} 对方
                </div>
                <div style={{ fontWeight: 700 }}>
                  <WordText text={entry.npcEn} onWordPress={onWordPress} />
                </div>
                {entry.npcZh ? <div className="muted">{entry.npcZh}</div> : null}
              </div>
              <button type="button" className="btn-ghost" aria-label="朗读对方台词" onClick={() => void playLine(entry.npcEn)}>
                <Volume2 size={18} />
              </button>
            </div>
            {entry.answerEn ? (
              <div className="row-item">
                <div style={{ flex: 1 }}>
                  <div className="muted" style={{ fontSize: 11 }}>
                    你的回复
                  </div>
                  <div style={{ fontWeight: 700 }}>
                    <WordText text={entry.answerEn} onWordPress={onWordPress} />
                  </div>
                  {entry.answerZh ? <div className="muted">{entry.answerZh}</div> : null}
                </div>
                <button type="button" className="btn-ghost" aria-label="朗读你的回复" onClick={() => void playLine(entry.answerEn)}>
                  <Volume2 size={18} />
                </button>
              </div>
            ) : null}
          </div>
        ))
      )}

      <WordPopup item={activeWord} onClose={() => setActiveWord(null)} />
    </div>
  );
}
