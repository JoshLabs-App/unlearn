import { Volume2, X } from 'lucide-react';
import { playWord } from '../game/audio';

export interface ActiveWordLookup {
  word: string;
  meaning: string;
  sentence?: string;
}

export function WordPopup({ item, onClose }: { item: ActiveWordLookup | null; onClose: () => void }) {
  if (!item) return null;
  return (
    <div className="modal-backdrop" data-unlearn-modal="open" onClick={onClose}>
      <div className="modal-card stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div className="inline-row">
            <strong style={{ fontSize: 22 }}>{item.word}</strong>
            <button
              type="button"
              className="btn-secondary"
              aria-label="播放单词发音"
              onClick={() => void playWord(item.word)}
            >
              <Volume2 size={16} />
              读音
            </button>
          </div>
          <button type="button" className="btn-ghost" aria-label="关闭" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div style={{ fontSize: 16, fontWeight: 700 }}>{item.meaning}</div>
        {item.sentence ? <div className="muted">语境：{item.sentence}</div> : null}
        <div className="pill pill--accent">已加入「待复习」队列，稍后会在剧情间隙再考一次</div>
      </div>
    </div>
  );
}
