import { Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import { playLine, playWord } from '../game/audio';
import { useGame } from '../game/GameContext';
import type { ReviewItem } from '../game/types';

function HighlightedSentence({ sentence, word }: { sentence: string; word: string }) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = sentence.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <div style={{ fontSize: 18, lineHeight: 1.4, fontWeight: 600 }}>
      {parts.map((part, i) =>
        part.toLowerCase() === word.toLowerCase() ? (
          <span key={i} className="word-token--known">
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </div>
  );
}

function ReviewRow({ item }: { item: ReviewItem }) {
  const isWord = item.kind === 'word';
  const sentence = isWord ? item.sentence : item.en;
  const sentenceZh = isWord ? item.sentenceZh : item.zh;
  const [revealed, setRevealed] = useState(false);

  const sourceLabel =
    item.source === 'wrong' ? '答错过' : item.source === 'tap' ? '查过词' : item.source === 'exposure' ? '反复出现' : null;

  const onPress = () => {
    setRevealed(true);
    void (isWord ? playWord(item.en) : playLine(item.en));
  };

  return (
    <button
      type="button"
      className={`review-row ${item.status === 'pendingFinal' ? 'review-row--mastered' : ''}`}
      onClick={onPress}
    >
      <div className="review-head">
        {isWord ? null : <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>💬 句</span>}
        {sourceLabel ? <span className="review-source">{sourceLabel}</span> : null}
        {revealed ? null : <span className="review-reveal-hint">点一下 看释义 · 听发音</span>}
      </div>

      {sentence ? (
        <HighlightedSentence sentence={sentence} word={item.en} />
      ) : (
        <div className="word-token--known" style={{ fontSize: 18 }}>
          {item.en}
        </div>
      )}

      {revealed ? (
        <div className="muted" style={{ fontSize: 14, marginTop: 2 }}>
          {isWord ? `${item.en} — ${item.zh}` : sentenceZh || item.zh}
        </div>
      ) : null}
    </button>
  );
}

export function ReviewPage() {
  const { state, startManualReview } = useGame();

  const items = useMemo(() => {
    const queue = state?.reviewQueue ?? [];
    return [...queue].sort((a, b) => (a.status === 'pendingFinal' ? 1 : 0) - (b.status === 'pendingFinal' ? 1 : 0));
  }, [state]);

  return (
    <div className="page-wrap stack-sm">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">待复习</h1>
          <div className="page-subtitle">{items.length} 条</div>
        </div>
        {items.length > 0 ? (
          <button type="button" className="btn-secondary" onClick={() => startManualReview()}>
            <Play size={14} /> 闪回自测
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="empty-state">还没有待复习的内容——答错的题、点查过的词都会出现在这里</div>
      ) : (
        <div className="stack-sm">
          {items.map((item, i) => (
            <ReviewRow key={`${item.kind}:${item.en}:${i}`} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
