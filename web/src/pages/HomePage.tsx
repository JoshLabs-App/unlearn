import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { getBookContent, getBookMeta } from '../game/contentStore';
import { useGame } from '../game/GameContext';
import { MAX_HEARTS } from '../game/hearts';
import {
  CEFR_VOCAB_THRESHOLDS,
  computeLevelProgress,
  computePlayerLevel,
  computeVocabStatsAcrossBooks,
  totalXpAcrossBooks,
} from '../game/progress';
import { DAILY_GOAL, localDateStr } from '../game/streak';

const COVERS: Record<string, string> = {
  'a-decade-apart': '/assets/cover-a-decade-apart.jpg',
  'baker-street': '/assets/cover-baker-street.jpg',
};

function greetingByHour(hour: number): string {
  if (hour < 5) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export function HomePage() {
  const navigate = useNavigate();
  const { content, state, hearts, books, currentBookId } = useGame();

  const vocabStats = useMemo(() => {
    if (!state || !content) return { encountered: 0, mastered: 0 };
    const entries = [
      { content, upToSceneIndex: state.sceneIndex, learnedVocab: state.learnedVocab },
      ...Object.entries(state.books ?? {}).map(([id, p]) => ({
        content: getBookContent(id),
        upToSceneIndex: p.sceneIndex,
        learnedVocab: p.learnedVocab,
      })),
    ];
    return computeVocabStatsAcrossBooks(entries, state.confirmedWords);
  }, [content, state]);

  if (!state || !content) return null;

  const total = content.scenes.length;
  const played = Math.min(state.sceneIndex, total);
  const pct = total > 0 ? Math.round((played / total) * 100) : 0;
  const started = played > 0 || (state.nodeId != null && state.nodeId !== content.scenes[0]?.startNode);
  const finished = !!state.finished;
  const currentScene = content.scenes[Math.min(played, total - 1)];

  const bookMetaNow = getBookMeta(currentBookId);
  const currentChapter = bookMetaNow.chapterList.find(
    (c) => played >= c.startScene && played < c.startScene + c.sceneCount,
  );
  const chapterLine = currentChapter?.title ?? content.chapterTitle;
  const toneIdx = played % 6;

  const today = localDateStr();
  const dailyCount = state.dailyCorrectDate === today ? state.dailyCorrectCount || 0 : 0;
  const dailyDone = dailyCount >= DAILY_GOAL;
  const dailyLeft = Math.max(0, DAILY_GOAL - dailyCount);
  const streak = state.streak ?? 0;
  const totalXp = totalXpAcrossBooks(state);
  const level = computePlayerLevel(totalXp).level;

  const cefr = computeLevelProgress(vocabStats.mastered);
  const cefrIdx = CEFR_VOCAB_THRESHOLDS.findIndex((t) => t.level === cefr.level);
  const nextLevel = cefrIdx >= 0 ? (CEFR_VOCAB_THRESHOLDS[cefrIdx + 1]?.level ?? 'B2 以上') : cefr.level;
  const cefrFloor = CEFR_VOCAB_THRESHOLDS.filter((t) => t.words <= vocabStats.mastered).pop()?.words ?? 0;
  const cefrPct = Math.max(
    2,
    Math.min(100, Math.round(((vocabStats.mastered - cefrFloor) / Math.max(1, cefr.target - cefrFloor)) * 100)),
  );

  let nudge: string;
  let ctaLabel: string;
  if (finished) {
    nudge = '整个故事已经读完了，随时可以从头再来一遍。';
    ctaLabel = '再读一遍';
  } else if (!started) {
    nudge = `《${bookMetaNow.title}》还没开始——第一句台词在「${content.scenes[0]?.subtitle ?? ''}」等你。`;
    ctaLabel = '开始读故事';
  } else if (dailyDone) {
    nudge = '今天的打卡已经完成，想读就接着往下读。';
    ctaLabel = '继续读故事';
  } else {
    nudge = `今天再答对 ${dailyLeft} 题就完成打卡，接着上次的地方读。`;
    ctaLabel = '继续读故事';
  }

  return (
    <div className="page-wrap">
      {/* 1. 问候行 */}
      <div className="greet-row">
        <div style={{ minWidth: 0 }}>
          <div className="greet-hello">{greetingByHour(new Date().getHours())}</div>
          <div className="greet-name">{state.playerName || '旅人'}</div>
        </div>
        <div className="chip-row">
          <span className="pill pill--streak">🔥 {streak}</span>
          <span className="pill pill--hearts">
            ❤️ {hearts}/{MAX_HEARTS}
          </span>
        </div>
      </div>
      <p className="home-nudge">{nudge}</p>

      {/* 2. 主卡：精装封面 + 当前幕 + 大按钮 */}
      <div className="hero-card">
        <div className="hero-top">
          {COVERS[currentBookId] ? (
            <img src={COVERS[currentBookId]} alt={bookMetaNow.title} className="hero-cover" />
          ) : (
            <div className="hero-cover">{bookMetaNow.emoji}</div>
          )}
          <div className="hero-body">
            <div className="hero-eyebrow">{chapterLine}</div>
            <div className="hero-scene-row">
              <div className={`scene-avatar-circle tone-${toneIdx}-bg`}>{currentScene?.avatar ?? '📖'}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="hero-scene-title">{currentScene?.title ?? content.chapterSubtitle}</div>
                <div className="hero-scene-sub">{currentScene?.subtitle ?? ''}</div>
              </div>
            </div>
            <div className="stack-sm" style={{ gap: 6 }}>
              <div className="progress-track">
                <div className={`progress-fill tone-${toneIdx}-fill`} style={{ width: `${finished ? 100 : pct}%` }} />
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                {finished ? '🏅 已通关' : started ? `第 ${played + 1} / ${total} 幕` : `共 ${total} 幕 · 还没开始`}
              </div>
            </div>
          </div>
        </div>
        <button type="button" className="btn-primary" onClick={() => navigate('/game')}>
          {ctaLabel}
        </button>
      </div>

      {/* 3. 今日三格 */}
      <div className="stat-grid-3">
        <button type="button" className={`stat-tile ${dailyDone ? 'stat-tile--done' : ''}`} onClick={() => navigate('/growth')}>
          <span className="stat-tile-icon">{dailyDone ? '✅' : '🎯'}</span>
          <span className="stat-tile-val">
            {Math.min(dailyCount, DAILY_GOAL)}/{DAILY_GOAL}
          </span>
          <span className="stat-tile-lbl">今日打卡</span>
        </button>
        <button type="button" className="stat-tile" onClick={() => navigate('/growth')}>
          <span className="stat-tile-icon">📚</span>
          <span className="stat-tile-val">{vocabStats.encountered}</span>
          <span className="stat-tile-lbl">接触词汇</span>
        </button>
        <button type="button" className="stat-tile" onClick={() => navigate('/growth')}>
          <span className="stat-tile-icon">⭐</span>
          <span className="stat-tile-val">Lv.{level}</span>
          <span className="stat-tile-lbl">等级</span>
        </button>
      </div>

      {/* 4. CEFR 进度卡 */}
      <button type="button" className="cefr-home-card" onClick={() => navigate('/growth')}>
        <div className="cefr-home-top">
          <span className="cefr-home-level">{cefr.level}</span>
          <span className="muted" style={{ fontWeight: 600 }}>
            掌握 {vocabStats.mastered} 词 · 接触 {vocabStats.encountered}
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${cefrPct}%` }} />
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          再掌握 {Math.max(0, cefr.target - vocabStats.mastered)} 个词进入 {nextLevel}
        </div>
      </button>

      {/* 5. 书架 */}
      <h2 className="section-heading">书架</h2>
      {books.map((book) => {
        const active = book.id === currentBookId;
        const saved = state.books?.[book.id];
        const at = active ? state.sceneIndex : saved?.sceneIndex;
        const bookStarted = active || saved !== undefined;
        const cover = COVERS[book.id];
        return (
          <button
            key={book.id}
            type="button"
            className={`shelf-card ${active ? 'shelf-card--active' : ''}`}
            onClick={() => navigate(`/book/${book.id}`)}
          >
            {cover ? <img src={cover} alt={book.title} className="shelf-cover" /> : <div className="shelf-cover">{book.emoji}</div>}
            <div className="shelf-body">
              <div className="inline-row" style={{ gap: 6 }}>
                <span className="shelf-tag">{book.tag}</span>
                {active ? <span className="shelf-badge">在读</span> : null}
              </div>
              <div className="shelf-title">
                {book.title} <span className="shelf-title-en">{book.titleEn}</span>
              </div>
              <p className="shelf-blurb">{book.blurb}</p>
              <div className="muted" style={{ fontSize: 12, fontWeight: 600, marginTop: 2 }}>
                {bookStarted ? `读到第 ${(at ?? 0) + 1} / ${book.scenes} 幕` : `${book.scenes} 幕 · 未开始`}
              </div>
            </div>
          </button>
        );
      })}

      <div className="shelf-placeholder">
        <div className="shelf-placeholder-cover" />
        <div className="shelf-body">
          <div className="muted" style={{ fontSize: 15, fontWeight: 700 }}>
            即将上架
          </div>
          <p className="shelf-blurb">每一本都是独立的故事，也是独立的一段完整课程。</p>
        </div>
      </div>
    </div>
  );
}
