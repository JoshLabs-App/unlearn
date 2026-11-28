import { Play, Volume2 } from 'lucide-react';
import { playLine, playWord } from '../game/audio';
import { useGame } from '../game/GameContext';

function sourceLabel(src?: 'wrong' | 'tap' | 'exposure') {
  if (src === 'tap') return '查词收藏';
  if (src === 'exposure') return '自然曝光';
  return '答错回顾';
}

export function ReviewPage() {
  const { state, startManualReview } = useGame();
  if (!state) return null;

  const queue = state.reviewQueue;

  return (
    <div className="page-wrap stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">待复习</h1>
          <p className="page-subtitle">答错的表达、点过的生词、曝光达标的新词都会自动汇集到这里</p>
        </div>
        {queue.length > 0 ? (
          <button type="button" className="btn-secondary" onClick={() => startManualReview()}>
            <Play size={15} /> 开始复习
          </button>
        ) : null}
      </div>

      {queue.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontSize: 32, marginBottom: 8 }}>✨</div>
          <div style={{ fontWeight: 700 }}>目前没有待复习条目</div>
          <div className="muted" style={{ marginTop: 6 }}>
            去追剧情吧！遇到生词点一下，或者答错时系统会自动帮你排进闪回复习。
          </div>
        </div>
      ) : (
        <div className="card">
          {queue.map((item, idx) => (
            <div key={`${item.en}-${idx}`} className="row-item">
              <div className="stack-sm" style={{ flex: 1 }}>
                <div className="inline-row" style={{ flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 16 }}>{item.en}</strong>
                  <span className="pill">{sourceLabel(item.source)}</span>
                  {item.status === 'pendingFinal' ? <span className="pill pill--gold">待拼词确认</span> : null}
                </div>
                <div className="muted">{item.zh}</div>
                {item.sentence && item.kind === 'word' ? (
                  <div className="muted" style={{ fontSize: 12 }}>
                    语境：{item.sentence}
                  </div>
                ) : null}
              </div>
              <div className="inline-row">
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label="朗读"
                  onClick={() => (item.kind === 'word' ? void playWord(item.en) : void playLine(item.en))}
                >
                  <Volume2 size={18} />
                </button>
                <button type="button" className="btn-secondary" onClick={() => startManualReview(item)}>
                  考一下
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
