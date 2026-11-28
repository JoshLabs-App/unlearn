import { BookOpen, Flame, Heart, Play, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CefrLevelBar } from '../components/CefrLevelBar';
import { useGame } from '../game/GameContext';
import { computePlayerLevel, totalXpAcrossBooks } from '../game/progress';

export function HomePage() {
  const navigate = useNavigate();
  const { state, content, books, bookMeta, currentBookId, changeBook, jumpToScene, hearts } = useGame();

  const totalXp = useMemo(() => (state ? totalXpAcrossBooks(state) : 0), [state]);
  const playerLevel = useMemo(() => computePlayerLevel(totalXp), [totalXp]);

  if (!state || !content || !bookMeta) return null;

  // 展示当前幕前后窗口，避免 938 幕一次性渲染卡顿
  const startIdx = Math.max(0, state.sceneIndex - 4);
  const endIdx = Math.min(content.scenes.length, state.sceneIndex + 12);
  const visibleScenes = content.scenes.slice(startIdx, endIdx);

  return (
    <div className="page-wrap stack-md">
      <div className="hero-stats">
        <div>
          <h1 className="page-title">别学英语</h1>
          <p className="page-subtitle">选对了故事往前走，选错了后面还会再遇到</p>
        </div>
        <div className="stat-chips">
          <span className="pill pill--gold">
            <Flame size={14} /> {state.streak} 天
          </span>
          <span className="pill pill--wrong">
            <Heart size={14} /> {hearts}/5
          </span>
          <span className="pill pill--accent">
            <Sparkles size={14} /> Lv.{playerLevel.level}
          </span>
        </div>
      </div>

      <CefrLevelBar />

      {/* 多本书书架 */}
      <div className="book-switcher">
        {books.map((b) => {
          const active = b.id === currentBookId;
          return (
            <button
              key={b.id}
              type="button"
              className={`book-card ${active ? 'book-card--active' : ''}`}
              onClick={() => changeBook(b.id)}
            >
              <div className="book-card-head">
                <span className="book-card-title">
                  {b.emoji} {b.title}
                </span>
                <span className="pill">{b.tag}</span>
              </div>
              <p className="book-card-blurb">{b.blurb}</p>
            </button>
          );
        })}
      </div>

      {/* 主线继续卡片 */}
      <div className="card stack-md">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18 }}>
              {bookMeta.emoji} {bookMeta.title}
            </div>
            <div className="muted">
              当前第 {state.sceneIndex + 1} / {content.scenes.length} 幕 · {content.scenes[state.sceneIndex]?.title}
            </div>
          </div>
          <span className="pill pill--accent">{Math.round(((state.sceneIndex + 1) / content.scenes.length) * 100)}%</span>
        </div>
        <button type="button" className="btn-primary" onClick={() => navigate('/game')}>
          <Play size={18} />
          {state.finished ? '重温故事' : state.sceneIndex === 0 ? '开始第一幕' : '继续当前剧情'}
        </button>
      </div>

      {/* 短篇集选章（如贝克街侦探） */}
      {!bookMeta.serial && bookMeta.chapterList.length > 0 ? (
        <div className="card stack-sm">
          <div className="inline-row" style={{ fontWeight: 800 }}>
            <BookOpen size={16} /> 章节目录（短篇集可任意跳读）
          </div>
          {bookMeta.chapterList.map((ch) => (
            <button
              key={ch.index}
              type="button"
              className="scene-row"
              onClick={() => {
                jumpToScene(ch.startScene);
                navigate('/game');
              }}
            >
              <div>
                <div style={{ fontWeight: 800 }}>
                  第 {ch.index} 章 · {ch.title}
                </div>
                <div className="muted">{ch.subtitle}</div>
              </div>
              <span className="pill">{ch.sceneCount} 幕</span>
            </button>
          ))}
        </div>
      ) : null}

      {/* 关卡地图 */}
      <div className="stack-sm">
        <div style={{ fontWeight: 800, fontSize: 15 }}>剧情进度地图</div>
        <div className="scene-list" style={{ marginTop: 0 }}>
          {visibleScenes.map((sc, offset) => {
            const idx = startIdx + offset;
            const isCurrent = idx === state.sceneIndex;
            const isDone = idx < state.sceneIndex;
            const canClick = isCurrent || isDone || !bookMeta.serial;
            return (
              <button
                key={sc.id}
                type="button"
                disabled={!canClick}
                className={`scene-row ${isCurrent ? 'scene-row--current' : isDone ? 'scene-row--done' : 'scene-row--locked'}`}
                onClick={() => {
                  if (idx !== state.sceneIndex) jumpToScene(idx);
                  navigate('/game');
                }}
              >
                <div className="inline-row">
                  <span className="scene-index">{idx + 1}</span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 15 }}>{sc.title}</div>
                    <div className="muted">{sc.subtitle}</div>
                  </div>
                </div>
                <span className="pill">{isCurrent ? '进行中' : isDone ? '已完成' : '未解锁'}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
