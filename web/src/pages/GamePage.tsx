import { Eye, EyeOff, Flame, Heart, RotateCcw, Volume2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { WordPopup, type ActiveWordLookup } from '../components/WordPopup';
import { WordText } from '../components/WordText';
import { playLine, playWord, stopPlayback } from '../game/audio';
import { pickContextualDistractor } from '../game/distractor';
import { useGame, type ChoiceOutcome } from '../game/GameContext';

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
    toggleZh,
    handleChoice,
    awaitingAdvance,
    confirmAdvance,
    transitionCard,
    dismissTransition,
    startHeartRecoveryFlashback,
    queueWordForReview,
    combo,
  } = useGame();

  const [lastOutcome, setLastOutcome] = useState<ChoiceOutcome | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [activeWord, setActiveWord] = useState<ActiveWordLookup | null>(null);

  const scene = content && state ? content.scenes[state.sceneIndex] : null;
  const node = scene && state ? scene.nodes[state.nodeId] : null;

  // 进入新节点时重置局部反馈并自动播放 NPC 台词
  useEffect(() => {
    setLastOutcome(null);
    setPickedKey(null);
    if (node?.npcLine.en) {
      void playLine(node.npcLine.en);
    }
    return () => {
      stopPlayback();
    };
  }, [state?.sceneIndex, state?.nodeId, node?.npcLine.en]);

  // 稳定构造三选一选项（2 原始项 + 1 语境无关语法通顺干扰项）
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
    // 确定性洗牌，避免正确选项永远排第一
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

  const nodeKeys = Object.keys(scene.nodes);
  const nodePos = Math.max(0, nodeKeys.indexOf(state.nodeId));
  const progressPct = Math.round(((nodePos + (awaitingAdvance ? 1 : 0)) / Math.max(1, nodeKeys.length)) * 100);

  const onWordPress = (word: string, meaning: string, sentence: string) => {
    void playWord(word);
    queueWordForReview(word, meaning, sentence, node.npcLine.zh);
    setActiveWord({ word, meaning, sentence });
  };

  const onPickChoice = async (c: RenderChoice) => {
    if (awaitingAdvance || hearts <= 0) return;
    setPickedKey(c.key);
    const outcome = await handleChoice(c.choiceIdx, c.text);
    setLastOutcome(outcome);
  };

  return (
    <div className="page-wrap stack-md">
      {/* 顶栏 */}
      <div className="game-topbar">
        <button type="button" className="btn-ghost" aria-label="返回书架" onClick={() => navigate('/')}>
          <X size={22} />
        </button>
        <div className="game-progress-track">
          <div className="game-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
        <button type="button" className="btn-ghost" aria-label="切换中文显示" onClick={toggleZh}>
          {hideZh ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <span className="pill pill--wrong">
          <Heart size={13} /> {hearts}
        </span>
      </div>

      {/* 场景标题与连击 */}
      <div className="inline-row" style={{ justifyContent: 'space-between' }}>
        <div className="muted">
          第 {state.sceneIndex + 1} 幕 · {scene.title}
        </div>
        {combo >= 2 ? (
          <span className="pill pill--gold">
            <Flame size={13} /> {combo} 连击
          </span>
        ) : null}
      </div>

      {state.finished ? (
        <div className="card stack-md" style={{ textAlign: 'center', padding: 28 }}>
          <div style={{ fontSize: 36 }}>{bookMeta?.emoji || '🎉'}</div>
          <h2 style={{ margin: 0 }}>这一部读完了！</h2>
          <p className="muted">{bookMeta?.outro}</p>
          <button type="button" className="btn-primary" onClick={() => navigate('/')}>
            回到书架
          </button>
        </div>
      ) : hearts <= 0 ? (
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
          {/* NPC 台词卡 */}
          <div className="npc-card">
            <div className="npc-head">
              <span className="npc-avatar">
                <span style={{ fontSize: 22 }}>{node.avatar || scene.avatar || '💬'}</span>
                <span>{scene.subtitle}</span>
              </span>
              <button
                type="button"
                className="btn-secondary"
                aria-label="再听一遍"
                onClick={() => void playLine(node.npcLine.en)}
              >
                <Volume2 size={16} /> 朗读
              </button>
            </div>
            <p className="npc-en">
              <WordText text={node.npcLine.en} onWordPress={onWordPress} />
            </p>
            {!hideZh || awaitingAdvance ? <p className="npc-zh">{node.npcLine.zh}</p> : null}
            <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
              点击任意带虚线的英文单词可查释义、听发音并自动收进「待复习」
            </div>
          </div>

          {/* 玩家回复选项 */}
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

          {/* 答题反馈与推进按钮 */}
          {lastOutcome && !lastOutcome.correct ? (
            <div className="feedback-banner feedback-banner--err stack-sm">
              <strong>{lastOutcome.freeMiss ? '再想想（本幕首次试错不扣心）' : '不太对，再试一次'}</strong>
              <div className="muted">{lastOutcome.hint}</div>
            </div>
          ) : null}

          {awaitingAdvance ? (
            <div className="feedback-banner feedback-banner--ok stack-sm">
              <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                <strong>
                  答对了！+{lastOutcome?.awardedXp ?? 10} XP
                  {lastOutcome?.isBonus ? '（双倍惊喜！）' : ''}
                  {lastOutcome?.comboBonusXp ? `（含连击 +${lastOutcome.comboBonusXp}）` : ''}
                </strong>
              </div>
              <button type="button" className="btn-primary" onClick={confirmAdvance}>
                继续剧情
              </button>
            </div>
          ) : null}
        </>
      )}

      {/* 幕间过场卡 */}
      {transitionCard ? (
        <div className="modal-backdrop" data-unlearn-modal="open">
          <div className="modal-card stack-md">
            <span className="pill pill--accent">剧情推进</span>
            <p style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{transitionCard.en}</p>
            <p className="muted" style={{ margin: 0 }}>
              {transitionCard.zh}
            </p>
            <button type="button" className="btn-primary" onClick={dismissTransition}>
              进入下一幕
            </button>
          </div>
        </div>
      ) : null}

      <WordPopup item={activeWord} onClose={() => setActiveWord(null)} />
    </div>
  );
}
