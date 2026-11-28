import { Play, Square } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { playLine, stopPlayback } from '../game/audio';
import { useGame } from '../game/GameContext';
import { buildFullScript, type HistoryEntry } from '../game/history';

const GAP_MS = 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface PlaylistItem {
  entryIndex: number;
  isPlayer: boolean;
  text: string;
}

function buildPlaylist(entries: HistoryEntry[]): PlaylistItem[] {
  const list: PlaylistItem[] = [];
  entries.forEach((entry, entryIndex) => {
    list.push({ entryIndex, isPlayer: false, text: entry.npcEn });
    if (entry.answerEn) list.push({ entryIndex, isPlayer: true, text: entry.answerEn });
  });
  return list;
}

export function HistoryPage() {
  const { content, hideZh, toggleZh } = useGame();
  const entries = useMemo(() => (content ? buildFullScript(content) : []), [content]);
  const playlist = useMemo(() => buildPlaylist(entries), [entries]);

  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [limit, setLimit] = useState(80);
  const playTokenRef = useRef(0);
  const isPlayingAll = playingIdx !== null;

  const playAllFrom = async (startIdx: number) => {
    const myToken = ++playTokenRef.current;
    for (let i = startIdx; i < playlist.length; i++) {
      if (myToken !== playTokenRef.current) return;
      setPlayingIdx(i);
      await playLine(playlist[i].text);
      if (myToken !== playTokenRef.current) return;
      await sleep(GAP_MS);
    }
    if (myToken === playTokenRef.current) setPlayingIdx(null);
  };

  const stopAll = () => {
    playTokenRef.current++;
    stopPlayback();
    setPlayingIdx(null);
  };

  const playingEntryIndex = playingIdx !== null ? playlist[playingIdx]?.entryIndex : null;
  const playingIsPlayer = playingIdx !== null ? playlist[playingIdx]?.isPlayer : false;

  return (
    <div className="page-wrap">
      <div className="page-header" style={{ alignItems: 'flex-start', marginBottom: 10 }}>
        <div>
          <h1 className="page-title">📖 全部对话</h1>
          <div className="page-subtitle">{entries.length} 句 · 完整剧本总览</div>
        </div>
        <button type="button" className="btn-secondary" onClick={toggleZh}>
          {hideZh ? '显示中文' : '隐藏中文'}
        </button>
      </div>

      <button
        type="button"
        className={`play-all-btn ${isPlayingAll ? 'play-all-btn--playing' : ''}`}
        onClick={() => (isPlayingAll ? stopAll() : void playAllFrom(0))}
      >
        {isPlayingAll ? <Square size={14} /> : <Play size={14} />}
        {isPlayingAll ? '停止播放' : '连续播放全部对话'}
      </button>

      <div>
        {entries.slice(0, limit).map((entry, index) => {
          const showSceneHeader = index === 0 || entries[index - 1].sceneId !== entry.sceneId;
          const npcPlaying = playingEntryIndex === index && !playingIsPlayer;
          const answerPlaying = playingEntryIndex === index && playingIsPlayer;
          return (
            <div key={`${entry.sceneId}:${index}`}>
              {showSceneHeader ? (
                <div className="chat-scene-head">
                  <span className="chat-scene-avatar">{entry.avatar}</span>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 800 }}>{entry.sceneTitle}</div>
                    <div className="muted">{entry.sceneSubtitle}</div>
                  </div>
                </div>
              ) : null}

              <div className="chat-npc-row">
                <span className="chat-line-avatar">{entry.avatar}</span>
                <button
                  type="button"
                  className={`chat-bubble ${npcPlaying ? 'chat-bubble--playing' : ''}`}
                  onClick={() => void playLine(entry.npcEn)}
                >
                  <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.4 }}>{entry.npcEn}</div>
                  {hideZh ? null : <div className="muted" style={{ marginTop: 4 }}>{entry.npcZh}</div>}
                </button>
              </div>

              {entry.answerEn ? (
                <div className="chat-answer-wrap">
                  <button
                    type="button"
                    className={`chat-answer-bubble ${answerPlaying ? 'chat-answer-bubble--playing' : ''}`}
                    onClick={() => void playLine(entry.answerEn)}
                  >
                    <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.4 }}>你：{entry.answerEn}</div>
                    {hideZh ? null : <div style={{ fontSize: 13, opacity: 0.85, marginTop: 4 }}>{entry.answerZh}</div>}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}

        {limit < entries.length ? (
          <button
            type="button"
            className="btn-surface"
            style={{ marginTop: 14 }}
            onClick={() => setLimit((prev) => prev + 100)}
          >
            加载更多（已显示 {limit} / {entries.length}）
          </button>
        ) : null}
      </div>
    </div>
  );
}
