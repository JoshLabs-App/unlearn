import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RotateCcw, Volume2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { WordPopup, type ActiveWordLookup } from '../components/WordPopup';
import { WordText } from '../components/WordText';
import { playLine, playWord, stopPlayback } from '../game/audio';
import { pickContextualDistractor } from '../game/distractor';
import { useGame, type ChoiceOutcome } from '../game/GameContext';
import { MAX_HEARTS } from '../game/hearts';
import { buildHistory } from '../game/history';
import { computeLevelProgress, computePlayerLevel, computeVocabStats, totalXpAcrossBooks } from '../game/progress';
import { localDateStr } from '../game/streak';

interface RenderChoice {
  key: string;
  text: string;
  zh?: string;
  choiceIdx: number;
  correct: boolean;
}

export function GamePage() {
  const navigate = useNavigate();
  const {
    state,
    content,
    bookMeta,
    hearts,
    hideZh,
    handleChoice,
    awaitingAdvance,
    confirmAdvance,
    transitionCard,
    dismissTransition,
    startHeartRecoveryFlashback,
    queueWordForReview,
    resetGame,
    bestCombo,
  } = useGame();

  const [lastOutcome, setLastOutcome] = useState<ChoiceOutcome | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [activeWord, setActiveWord] = useState<ActiveWordLookup | null>(null);
  const [browseIndex, setBrowseIndex] = useState<number | null>(null);

  const scene = content && state ? content.scenes[state.sceneIndex] : null;
  const node = scene && state ? scene.nodes[state.nodeId] : null;

  const history = useMemo(() => {
    if (!content || !state) return [];
    return buildHistory(content, state.sceneIndex, state.nodeId);
  }, [content, state]);

  const vocabStats = useMemo(() => {
    if (!content || !state) return { encountered: 0, mastered: 0 };
    return computeVocabStats(content, state.sceneIndex, state);
  }, [content, state]);

  useEffect(() => {
    setLastOutcome(null);
    setPickedKey(null);
    setBrowseIndex(null);
    if (node?.npcLine.en) {
      void playLine(node.npcLine.en);
    }
    return () => {
      stopPlayback();
    };
  }, [state?.sceneIndex, state?.nodeId, node?.npcLine.en]);

  const choices: RenderChoice[] = useMemo(() => {
    if (!content || !state || !scene || !node) return [];
    const list: RenderChoice[] = node.choices.map((c, idx) => ({
      key: `orig-${idx}`,
      text: c.text,
      zh: c.zh,
      choiceIdx: idx,
      correct: c.correct,
    }));
    const extra = pickContextualDistractor(content, state.sceneIndex, state.nodeId, node);
    if (extra) {
      list.push({
        key: 'extra-distractor',
        text: extra.text,
        zh: extra.zh,
        choiceIdx: -1,
        correct: false,
      });
    }
    const seed = `${state.sceneIndex}:${state.nodeId}`;
    let hash = 0;
    for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    for (let i = list.length - 1; i > 0; i--) {
      hash = (hash * 1664525 + 1013904223) >>> 0;
      const j = hash % (i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }, [content, state?.sceneIndex, state?.nodeId, scene, node]);

  if (!state || !content || !scene || !node) return null;

  const totalXp = totalXpAcrossBooks(state);
  const playerLevel = computePlayerLevel(totalXp);
  const cefr = computeLevelProgress(vocabStats.mastered);
  const today = localDateStr();
  const checkedInToday = state.lastStreakDate === today;

  const browsing = browseIndex !== null;
  const browseEntry = browsing ? history[browseIndex] : null;
  const toneIdx = (browseEntry ? browseEntry.sceneIndex : state.sceneIndex) % 6;

  const displayAvatar = browseEntry ? browseEntry.avatar : node.avatar || scene.avatar;
  const displaySceneTitle = browseEntry ? browseEntry.sceneTitle : scene.title;
  const displaySceneSubtitle = browseEntry ? browseEntry.sceneSubtitle : scene.subtitle;
  const displayNpcEn = browseEntry ? browseEntry.npcEn : node.npcLine.en;
  const displayNpcZh = browseEntry ? browseEntry.npcZh : node.npcLine.zh;

  const onWordPress = (word: string, meaning: string, sentence: string) => {
    void playWord(word);
    queueWordForReview(word, meaning, sentence, displayNpcZh);
    setActiveWord({ word, meaning, sentence });
  };

  const onPickChoice = async (c: RenderChoice) => {
    if (awaitingAdvance || hearts <= 0) return;
    setPickedKey(c.key);
    const outcome = await handleChoice(c.choiceIdx, c.text);
    setLastOutcome(outcome);
  };

  const prevHistory = () => {
    if (history.length === 0) return;
    if (browseIndex === null) setBrowseIndex(history.length - 1);
    else if (browseIndex > 0) setBrowseIndex(browseIndex - 1);
  };

  const nextHistory = () => {
    if (browseIndex === null) return;
    if (browseIndex < history.length - 1) setBrowseIndex(browseIndex + 1);
    else setBrowseIndex(null);
  };

  return (
    <div style={{ paddingBottom: 80 }}>
      {/* 原版常驻 HUD */}
      <div className="game-hud">
        <button type="button" className="btn-ghost" aria-label="返回首页" onClick={() => navigate('/')}>
          <X size={20} />
        </button>
        <div className="game-hud-mid">
          <span className="inline-row" style={{ gap: 4, fontWeight: 800, fontSize: 14 }}>
            🔥 {state.streak || 0}
            {state.streakFreezes > 0 ? <span className="muted">🧊{state.streakFreezes}</span> : null}
          </span>
          <span className={`hud-pill-outline tone-${toneIdx}-ring`}>{cefr.level}</span>
          <span className="pill pill--gold">⭐ Lv.{playerLevel.level}</span>
          <span className="pill pill--hearts">
            ❤️ {hearts}/{MAX_HEARTS}
          </span>
        </div>
      </div>

      <div className="page-wrap stack-md" style={{ paddingTop: 4 }}>
        {!checkedInToday ? (
          <div className="streak-banner">
            🔥 {state.streak || 0}-day streak · Answer one right today to keep it going!
          </div>
        ) : null}

        {/* 金色玩家等级进度条 */}
        <div className="stack-sm" style={{ gap: 6 }}>
          <div className="progress-track" style={{ height: 11 }}>
            <div className="progress-fill progress-fill--gold" style={{ width: `${playerLevel.pct}%` }} />
          </div>
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, textAlign: 'center' }}>
            ⭐ Lv.{playerLevel.level} · {totalXp} XP · {playerLevel.xpForNext - playerLevel.xpIntoLevel} to next level
          </div>
        </div>

        {state.finished ? (
          <div className="card stack-md" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ fontSize: 40 }}>🏅</div>
            <h2 style={{ margin: 0 }}>Chapter Complete!</h2>
            <p className="muted" style={{ margin: 0 }}>
              {bookMeta?.outro}
            </p>
            <div className="stat-grid-3" style={{ marginTop: 0 }}>
              <div className="stat-tile">
                <span className="stat-tile-val">{totalXp}</span>
                <span className="stat-tile-lbl">Total XP</span>
              </div>
              <div className="stat-tile">
                <span className="stat-tile-val">{vocabStats.encountered}</span>
                <span className="stat-tile-lbl">Words Seen</span>
              </div>
              <div className="stat-tile">
                <span className="stat-tile-val">{bestCombo}</span>
                <span className="stat-tile-lbl">Best Combo</span>
              </div>
            </div>
            <button type="button" className="btn-primary" onClick={resetGame}>
              Play Again
            </button>
          </div>
        ) : hearts <= 0 && state.reviewQueue.length > 0 ? (
          <div className="card stack-md" style={{ textAlign: 'center', padding: 24 }}>
            <div style={{ fontSize: 32 }}>❤️‍🩹</div>
            <h2 style={{ margin: 0 }}>爱心暂时用完了</h2>
            <p className="muted">复习几道错题或生词，马上恢复爱心继续追故事。</p>
            <button type="button" className="btn-primary" onClick={startHeartRecoveryFlashback}>
              <RotateCcw size={16} /> 复习恢复爱心
            </button>
          </div>
        ) : (
          <>
            {/* 6 色场景大卡 */}
            <div className={`game-scene-card tone-${toneIdx}-bg`}>
              <div className="game-scene-head">
                <div className={`game-avatar tone-${toneIdx}-ring`}>{displayAvatar}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>{displaySceneTitle}</div>
                  <div className="muted">{displaySceneSubtitle}</div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  aria-label="播放台词"
                  onClick={() => void playLine(displayNpcEn)}
                >
                  <Volume2 size={16} />
                </button>
              </div>

              <div className="dialogue-bubble" onClick={() => void playLine(displayNpcEn)}>
                <p className="npc-en">
                  <WordText text={displayNpcEn} onWordPress={onWordPress} />
                </p>
                {!hideZh || awaitingAdvance || browsing ? <p className="npc-zh">{displayNpcZh}</p> : null}
              </div>
            </div>

            {browsing && browseEntry ? (
              <div className="card stack-sm">
                <div className="muted">回看模式 · 你当时的回复</div>
                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--accent-deep)' }}>{browseEntry.answerEn}</div>
                {!hideZh && browseEntry.answerZh ? <div className="muted">{browseEntry.answerZh}</div> : null}
                <button type="button" className="btn-primary" onClick={() => setBrowseIndex(null)}>
                  回到当前进度
                </button>
              </div>
            ) : (
              <>
                <div className="choices-stack">
                  {choices.map((c) => {
                    const isPicked = pickedKey === c.key;
                    const cls =
                      awaitingAdvance && c.correct
                        ? 'choice-btn choice-btn--correct'
                        : isPicked && lastOutcome && !lastOutcome.correct
                          ? 'choice-btn choice-btn--wrong'
                          : 'choice-btn';
                    return (
                      <button
                        key={c.key}
                        type="button"
                        className={cls}
                        disabled={awaitingAdvance}
                        onClick={() => void onPickChoice(c)}
                      >
                        <span className="choice-en">{c.text}</span>
                        {(!hideZh || awaitingAdvance) && c.zh ? <span className="choice-zh">{c.zh}</span> : null}
                      </button>
                    );
                  })}
                </div>

                {lastOutcome && !lastOutcome.correct ? (
                  <div className="feedback-banner feedback-banner--err stack-sm">
                    <strong>{lastOutcome.freeMiss ? '再想想（本幕首次试错不扣心）' : '不太对，再试一次'}</strong>
                    <div className="muted">{lastOutcome.hint}</div>
                  </div>
                ) : null}

                {awaitingAdvance ? (
                  <div className="feedback-banner feedback-banner--ok stack-sm">
                    <strong>
                      答对了！+{lastOutcome?.awardedXp ?? 10} XP
                      {lastOutcome?.isBonus ? '（双倍惊喜！）' : ''}
                      {lastOutcome?.comboBonusXp ? ` · ⚡ 连击 x${lastOutcome.combo}` : ''}
                    </strong>
                    <button type="button" className="btn-primary" onClick={confirmAdvance}>
                      继续
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </>
        )}
      </div>

      {/* 原版底部历史回顾翻页栏 */}
      <div className="game-browse-bar">
        <div className="game-browse-inner">
          <button
            type="button"
            className="btn-ghost"
            disabled={history.length === 0 || browseIndex === 0}
            onClick={() => setBrowseIndex(0)}
            aria-label="回到开头"
          >
            <ChevronsLeft size={20} />
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={history.length === 0 || browseIndex === 0}
            onClick={prevHistory}
            aria-label="上一句"
          >
            <ChevronLeft size={20} />
          </button>
          <span className="muted" style={{ fontWeight: 700 }}>
            {browsing ? `回顾 ${(browseIndex ?? 0) + 1} / ${history.length}` : `第 ${state.sceneIndex + 1} / ${content.scenes.length} 幕`}
          </span>
          <button type="button" className="btn-ghost" disabled={!browsing} onClick={nextHistory} aria-label="下一句">
            <ChevronRight size={20} />
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={!browsing}
            onClick={() => setBrowseIndex(null)}
            aria-label="回到最新"
          >
            <ChevronsRight size={20} />
          </button>
        </div>
      </div>

      {transitionCard ? (
        <div className="modal-backdrop" data-unlearn-modal="open">
          <div className="modal-card stack-md">
            <span className="pill pill--accent">剧情推进</span>
            <p style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{transitionCard.en}</p>
            <p className="muted" style={{ margin: 0 }}>
              {transitionCard.zh}
            </p>
            <button type="button" className="btn-primary" onClick={dismissTransition}>
              确定
            </button>
          </div>
        </div>
      ) : null}

      <WordPopup item={activeWord} onClose={() => setActiveWord(null)} />
    </div>
  );
}
