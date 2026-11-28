import { ArrowLeft, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { WordPopup, type ActiveWordLookup } from '../components/WordPopup';
import { WordText } from '../components/WordText';
import { playLine, playWord } from '../game/audio';
import { collectCategorySentences, type CategorySentence } from '../game/category';
import { useGame } from '../game/GameContext';

function CategoryRow({
  sentence,
  onWordPress,
}: {
  sentence: CategorySentence;
  onWordPress: (word: string, meaning: string, sentenceEn: string, sentenceZh: string) => void;
}) {
  const [revealed, setRevealed] = useState(false);

  return (
    <div className="card inline-row" style={{ alignItems: 'flex-start', padding: 12 }}>
      <button
        type="button"
        className="chat-line-avatar"
        style={{ width: 32, height: 32, borderRadius: 16 }}
        aria-label="播放例句"
        onClick={() => {
          setRevealed(true);
          void playLine(sentence.en);
        }}
      >
        <Play size={14} />
      </button>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.45 }}>
          <WordText text={sentence.en} onWordPress={(w, m) => onWordPress(w, m, sentence.en, sentence.zh)} />
        </div>
        {revealed ? <div className="muted" style={{ marginTop: 4 }}>{sentence.zh}</div> : null}
      </div>
    </div>
  );
}

export function CategoryPage() {
  const navigate = useNavigate();
  const { skill } = useParams<{ skill: string }>();
  const { content, queueWordForReview } = useGame();
  const [activeWord, setActiveWord] = useState<ActiveWordLookup | null>(null);

  const meta = skill && content ? content.skillMeta[skill] : undefined;
  const sentences = useMemo(
    () => (skill && content ? collectCategorySentences(content, skill) : []),
    [content, skill],
  );

  if (!meta) {
    return (
      <div className="page-wrap">
        <button type="button" className="btn-ghost" onClick={() => navigate(-1)}>
          <ArrowLeft size={18} /> 返回
        </button>
        <div className="empty-state">没找到这个分类</div>
      </div>
    );
  }

  return (
    <div className="page-wrap stack-md">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <button type="button" className="btn-ghost" onClick={() => navigate(-1)}>
          <ArrowLeft size={18} /> 返回
        </button>
      </div>
      <div>
        <h1 className="page-title" style={{ fontSize: 22 }}>
          {meta.icon} {meta.labelEn} <span className="section-heading-zh">{meta.label}</span>
        </h1>
        <p className="page-subtitle">共 {sentences.length} 句 · 点播放听原声并展开中文</p>
      </div>

      <div className="stack-sm">
        {sentences.slice(0, 120).map((s, i) => (
          <CategoryRow
            key={`${s.en}:${i}`}
            sentence={s}
            onWordPress={(word, meaning, en, zh) => {
              void playWord(word);
              queueWordForReview(word, meaning, en, zh);
              setActiveWord({ word, meaning, sentence: en });
            }}
          />
        ))}
      </div>

      <WordPopup item={activeWord} onClose={() => setActiveWord(null)} />
    </div>
  );
}
