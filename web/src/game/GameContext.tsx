import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../auth/AuthContext';
import { pullCloudSave, pushCloudSaveDebounced, pushLeaderboardDebounced } from '../auth/accountApi';
import { onNativeEvent } from '../bridge/native';
import { computeUnlocked } from './achievements';
import { playLine, stopPlayback } from './audio';
import { getBookContent, getBookMeta, getBooks, initContentStore, MAIN_BOOK_ID, type BookMeta } from './contentStore';
import { lookupWord } from './dictionary';
import { hapticError, hapticSuccess } from './haptics';
import { loseHeart, msUntilNextHeart, syncHearts } from './hearts';
import { computeSkillMax, totalXpAcrossBooks } from './progress';
import {
  addWrongAnswerToReview,
  enqueueExposureReviews,
  pickFlashbackItems,
  resolveFlashbackAnswer,
} from './review';
import { playCorrectSfx, playLevelUpSfx, playWrongSfx } from './sfx';
import {
  clearPersistedState,
  cloneState,
  freshState,
  loadState,
  normalizeState,
  persistState,
  switchBook,
} from './state';
import { registerDailyProgress } from './streak';
import type { GameContent, GameState, ReviewItem, SceneTransition } from './types';

const BONUS_XP_CHANCE = 0.2;
const BONUS_XP_MULTIPLIER = 2;
const COMBO_BONUS_EVERY = 3;
const COMBO_BONUS_XP = 5;
const FLASHBACK_STEP_DELAY_MS = 1100;
const ZH_HIDE_KEY = 'unlearn.hideZh.v1';

export type FlashbackMode = 'sceneEnd' | 'heartRecovery' | 'manual';

export interface FlashbackSession {
  queue: ReviewItem[];
  mode: FlashbackMode;
  label: string;
  feedback: { correct: boolean; answerEn: string; xpAwarded: number; heartGained: boolean } | null;
}

export interface FlashbackOutcome {
  correct: boolean;
  xpAwarded: number;
  heartGained: boolean;
}

export interface ChoiceOutcome {
  correct: boolean;
  awardedXp?: number;
  isBonus?: boolean;
  justHitGoal?: boolean;
  hint?: string;
  combo?: number;
  comboBonusXp?: number;
  isNewComboRecord?: boolean;
  usedFreeze?: boolean;
  earnedFreeze?: boolean;
  freeMiss?: boolean;
}

interface GameContextValue {
  ready: boolean;
  content: GameContent | null;
  skillMax: Record<string, number>;
  state: GameState | null;
  hearts: number;
  nextHeartInMs: number;
  hideZh: boolean;
  toggleZh: () => void;
  setPlayerName: (name: string) => void;
  setEquippedTitle: (title: string | null) => void;
  flashback: FlashbackSession | null;
  transitionCard: SceneTransition | null;
  dismissTransition: () => void;
  handleChoice: (choiceIdx: number, extraText?: string) => Promise<ChoiceOutcome>;
  awaitingAdvance: boolean;
  confirmAdvance: () => void;
  answerFlashback: (answer: string) => FlashbackOutcome | undefined;
  closeFlashback: () => void;
  startHeartRecoveryFlashback: () => void;
  startManualReview: (item?: ReviewItem) => void;
  resetGame: () => void;
  currentBookId: string;
  books: BookMeta[];
  bookMeta: BookMeta | null;
  changeBook: (bookId: string) => void;
  jumpToScene: (sceneIndex: number) => void;
  queueWordForReview: (word: string, meaning: string, sentence?: string, sentenceZh?: string) => void;
  combo: number;
  bestCombo: number;
  flawlessPulse: number | null;
  newAchievementPulse: { key: number; ids: string[] } | null;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ready, setReady] = useState(false);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [hideZh, setHideZh] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ZH_HIDE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [flashback, setFlashback] = useState<FlashbackSession | null>(null);
  const [transitionCard, setTransitionCard] = useState<SceneTransition | null>(null);
  const [hearts, setHearts] = useState(5);
  const [nextHeartInMs, setNextHeartInMs] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [awaitingAdvance, setAwaitingAdvance] = useState(false);
  const [flawlessPulse, setFlawlessPulse] = useState<number | null>(null);
  const [newAchievementPulse, setNewAchievementPulse] = useState<{ key: number; ids: string[] } | null>(null);

  const stateRef = useRef<GameState | null>(null);
  const flashbackRef = useRef<FlashbackSession | null>(null);
  const pendingNextRef = useRef<string | null>(null);
  const sceneHadMistakeRef = useRef(false);
  const sceneFreeMissRef = useRef(false);
  const userRef = useRef(user);
  userRef.current = user;
  flashbackRef.current = flashback;

  const currentBookId = gameState?.currentBookId ?? MAIN_BOOK_ID;
  const books = useMemo(() => (ready ? getBooks() : []), [ready]);
  const content = useMemo(() => (ready ? getBookContent(currentBookId) : null), [ready, currentBookId]);
  const bookMeta = useMemo(() => (ready ? getBookMeta(currentBookId) : null), [ready, currentBookId]);
  const skillMax = useMemo(() => (content ? computeSkillMax(content) : {}), [content]);

  // 初始化离线内容与本地存档
  useEffect(() => {
    let active = true;
    void initContentStore().then(() => {
      if (!active) return;
      const loaded = loadState(getBookContent);
      syncHearts(loaded);
      stateRef.current = loaded;
      setGameState(loaded);
      setHearts(loaded.hearts);
      setNextHeartInMs(msUntilNextHeart(loaded));
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // 登录后拉取云端存档并按最新 lastActiveAt 合并
  useEffect(() => {
    if (!ready || !user) return;
    let active = true;
    void pullCloudSave().then((remote) => {
      if (!active || !stateRef.current) return;
      if (remote && (remote.lastActiveAt ?? 0) > (stateRef.current.lastActiveAt ?? 0)) {
        const merged = normalizeState(remote, getBookContent);
        syncHearts(merged);
        stateRef.current = merged;
        persistState(merged);
        setGameState(merged);
        setHearts(merged.hearts);
      } else {
        pushCloudSaveDebounced(stateRef.current);
      }
      const cur = stateRef.current;
      if (cur) {
        pushLeaderboardDebounced(cur.playerName || '故事旅人', totalXpAcrossBooks(cur));
      }
    });
    return () => {
      active = false;
    };
  }, [ready, user]);

  // 原生壳切后台时静默推云端
  useEffect(() => {
    const off = onNativeEvent('app.lifecycle', ({ state }) => {
      if (state === 'background' && stateRef.current && userRef.current) {
        pushCloudSaveDebounced(stateRef.current);
      }
    });
    return off;
  }, []);

  // 爱心倒计时刷新
  useEffect(() => {
    const timer = setInterval(() => {
      const cur = stateRef.current;
      if (!cur) return;
      const prev = cur.hearts;
      syncHearts(cur);
      if (cur.hearts !== prev) {
        persistState(cur);
        setGameState(cloneState(cur));
      }
      setHearts(cur.hearts);
      setNextHeartInMs(msUntilNextHeart(cur));
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const mutate = useCallback(<T,>(fn: (draft: GameState) => T): T => {
    const base = stateRef.current;
    if (!base) throw new Error('Game state not ready');
    const draft = cloneState(base);
    const result = fn(draft);
    draft.lastActiveAt = Date.now();

    const existingSet = new Set(draft.unlockedAchievements || []);
    const allUnlocked = computeUnlocked(draft);
    const newlyUnlocked = allUnlocked.filter((id) => !existingSet.has(id));
    if (newlyUnlocked.length > 0) {
      draft.unlockedAchievements = [...draft.unlockedAchievements, ...newlyUnlocked];
      setNewAchievementPulse({ key: Date.now(), ids: newlyUnlocked });
      playLevelUpSfx();
    }

    stateRef.current = draft;
    setGameState(draft);
    setHearts(draft.hearts);
    setNextHeartInMs(msUntilNextHeart(draft));
    persistState(draft);

    if (userRef.current) {
      pushCloudSaveDebounced(draft);
      pushLeaderboardDebounced(draft.playerName || '故事旅人', totalXpAcrossBooks(draft));
    }
    return result;
  }, []);

  const toggleZh = useCallback(() => {
    setHideZh((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ZH_HIDE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const setPlayerName = useCallback(
    (name: string) => {
      const trimmed = name.trim().slice(0, 20);
      if (!trimmed) return;
      mutate((draft) => {
        draft.playerName = trimmed;
      });
    },
    [mutate],
  );

  const setEquippedTitle = useCallback(
    (title: string | null) => {
      mutate((draft) => {
        draft.equippedTitle = title;
      });
    },
    [mutate],
  );

  const goToNextScene = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const curContent = getBookContent(cur.currentBookId);
    const curSceneIdx = cur.sceneIndex;
    const wasFlawless = !sceneHadMistakeRef.current;

    sceneHadMistakeRef.current = false;
    sceneFreeMissRef.current = false;

    const { nextScene, finishedNow, flashbackItems } = mutate((draft) => {
      if (wasFlawless) {
        draft.flawlessScenes = (draft.flawlessScenes || 0) + 1;
      }
      enqueueExposureReviews(draft, curContent, curSceneIdx, (w) => lookupWord(w)?.meaning ?? null);

      const nextIdx = draft.sceneIndex + 1;
      if (nextIdx >= curContent.scenes.length) {
        draft.finished = true;
        return { nextScene: null, finishedNow: true, flashbackItems: [] as ReviewItem[] };
      }
      const next = curContent.scenes[nextIdx];
      draft.sceneIndex = nextIdx;
      draft.nodeId = next.startNode;
      const items = pickFlashbackItems(draft);
      return { nextScene: next, finishedNow: false, flashbackItems: items };
    });

    if (wasFlawless) {
      setFlawlessPulse(Date.now());
    }
    if (finishedNow) {
      playLevelUpSfx();
      return;
    }
    if (nextScene?.transition) {
      setTransitionCard(nextScene.transition);
    }
    if (flashbackItems.length > 0) {
      setFlashback({
        queue: flashbackItems,
        mode: 'sceneEnd',
        label: '幕间闪回复习',
        feedback: null,
      });
    }
  }, [mutate]);

  const dismissTransition = useCallback(() => {
    setTransitionCard(null);
  }, []);

  const confirmAdvance = useCallback(() => {
    if (!awaitingAdvance) return;
    setAwaitingAdvance(false);
    const nextNodeId = pendingNextRef.current;
    pendingNextRef.current = null;
    if (nextNodeId) {
      mutate((draft) => {
        draft.nodeId = nextNodeId;
      });
    } else {
      goToNextScene();
    }
  }, [awaitingAdvance, goToNextScene, mutate]);

  const handleChoice = useCallback(
    async (choiceIdx: number, extraText?: string): Promise<ChoiceOutcome> => {
      const cur = stateRef.current;
      if (!cur || awaitingAdvance) return { correct: false };
      const curContent = getBookContent(cur.currentBookId);
      const scene = curContent.scenes[cur.sceneIndex];
      const node = scene?.nodes[cur.nodeId];
      if (!scene || !node) return { correct: false };

      const picked = choiceIdx >= 0 ? node.choices[choiceIdx] : null;
      const spokenText = picked ? picked.text : extraText || '';
      if (spokenText) {
        void playLine(spokenText);
      }

      if (picked && picked.correct) {
        hapticSuccess();
        playCorrectSfx();
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        const isNewRecord = nextCombo > bestCombo;
        if (isNewRecord) setBestCombo(nextCombo);

        const baseXp = picked.xp ?? 10;
        const isBonus = Math.random() < BONUS_XP_CHANCE;
        const comboBonusXp = nextCombo > 0 && nextCombo % COMBO_BONUS_EVERY === 0 ? COMBO_BONUS_XP : 0;
        const awardedXp = baseXp * (isBonus ? BONUS_XP_MULTIPLIER : 1) + comboBonusXp;

        const dailyResult = mutate((draft) => {
          draft.skills[node.skill] = (draft.skills[node.skill] || 0) + awardedXp;
          if (!draft.learnedVocab.some((v) => v.en === picked.text)) {
            draft.learnedVocab.push({ en: picked.text, zh: picked.zh || '', skill: node.skill });
          }
          if (nextCombo > (draft.allTimeBestCombo || 0)) {
            draft.allTimeBestCombo = nextCombo;
          }
          return registerDailyProgress(draft);
        });

        pendingNextRef.current = node.next;
        setAwaitingAdvance(true);

        return {
          correct: true,
          awardedXp,
          isBonus,
          justHitGoal: dailyResult.justHitGoal,
          combo: nextCombo,
          comboBonusXp: comboBonusXp || undefined,
          isNewComboRecord: isNewRecord && nextCombo >= 3,
          usedFreeze: dailyResult.usedFreeze,
          earnedFreeze: dailyResult.earnedFreeze,
        };
      }

      // 答错路径：每幕送 1 次免费试错，不立刻扣心
      hapticError();
      playWrongSfx();
      setCombo(0);
      sceneHadMistakeRef.current = true;
      const isFreeMiss = !sceneFreeMissRef.current;
      sceneFreeMissRef.current = true;

      const rightChoice = node.choices.find((c) => c.correct);
      mutate((draft) => {
        if (!isFreeMiss) {
          loseHeart(draft);
        }
        if (rightChoice) {
          addWrongAnswerToReview(draft, rightChoice.text, rightChoice.zh || node.npcLine.zh, node.npcLine.en, node.npcLine.zh);
        }
      });

      return {
        correct: false,
        hint: node.hintOnWrong,
        freeMiss: isFreeMiss,
      };
    },
    [awaitingAdvance, bestCombo, combo, mutate],
  );

  const answerFlashback = useCallback(
    (answer: string): FlashbackOutcome | undefined => {
      const fb = flashbackRef.current;
      if (!fb || fb.feedback || fb.queue.length === 0) return undefined;
      const item = fb.queue[0];

      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim();
      const isCorrect = norm(answer) === norm(item.en);
      const res = mutate((draft) => {
        const curContent = getBookContent(draft.currentBookId);
        return resolveFlashbackAnswer(draft, item, isCorrect, {
          heartRecoveryMode: fb.mode === 'heartRecovery',
          content: curContent,
        });
      });
      const outcome: FlashbackOutcome = {
        correct: isCorrect,
        xpAwarded: res.xpAwarded,
        heartGained: res.heartGained,
      };

      if (outcome.correct) {
        hapticSuccess();
        playCorrectSfx();
        void playLine(item.en);
      } else {
        hapticError();
        playWrongSfx();
      }

      setFlashback((prev) =>
        prev
          ? {
              ...prev,
              feedback: {
                correct: outcome.correct,
                answerEn: item.en,
                xpAwarded: outcome.xpAwarded,
                heartGained: outcome.heartGained,
              },
            }
          : null,
      );

      setTimeout(() => {
        setFlashback((prev) => {
          if (!prev) return null;
          const rest = prev.queue.slice(1);
          if (rest.length === 0) return null;
          return { ...prev, queue: rest, feedback: null };
        });
      }, FLASHBACK_STEP_DELAY_MS);

      return outcome;
    },
    [mutate],
  );

  const closeFlashback = useCallback(() => {
    setFlashback(null);
  }, []);

  const startHeartRecoveryFlashback = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const pool = cur.reviewQueue.slice(0, 3);
    if (pool.length === 0) {
      mutate((draft) => {
        draft.hearts = Math.min(5, draft.hearts + 1);
      });
      return;
    }
    setFlashback({
      queue: pool,
      mode: 'heartRecovery',
      label: '复习恢复爱心',
      feedback: null,
    });
  }, [mutate]);

  const startManualReview = useCallback((item?: ReviewItem) => {
    const cur = stateRef.current;
    if (!cur) return;
    const queue = item ? [item] : cur.reviewQueue.slice(0, 5);
    if (queue.length === 0) return;
    setFlashback({
      queue,
      mode: 'manual',
      label: '主动复习',
      feedback: null,
    });
  }, []);

  const queueWordForReview = useCallback(
    (word: string, meaning: string, sentence?: string, sentenceZh?: string) => {
      mutate((draft) => {
        const key = word.toLowerCase();
        if (draft.reviewQueue.some((r) => r.kind === 'word' && r.en.toLowerCase() === key)) return;
        draft.reviewQueue.unshift({
          en: word,
          zh: meaning,
          kind: 'word',
          source: 'tap',
          streak: 0,
          status: 'active',
          queuedAtScene: draft.sceneIndex,
          sentence,
          sentenceZh,
        });
      });
    },
    [mutate],
  );

  const changeBook = useCallback(
    (bookId: string) => {
      stopPlayback();
      setAwaitingAdvance(false);
      pendingNextRef.current = null;
      sceneHadMistakeRef.current = false;
      sceneFreeMissRef.current = false;
      mutate((draft) => {
        const target = getBookContent(bookId);
        const switched = switchBook(draft, bookId, target);
        Object.assign(draft, switched);
      });
    },
    [mutate],
  );

  const jumpToScene = useCallback(
    (sceneIndex: number) => {
      stopPlayback();
      setAwaitingAdvance(false);
      pendingNextRef.current = null;
      sceneHadMistakeRef.current = false;
      sceneFreeMissRef.current = false;
      mutate((draft) => {
        const curContent = getBookContent(draft.currentBookId);
        const clamped = Math.max(0, Math.min(curContent.scenes.length - 1, sceneIndex));
        draft.sceneIndex = clamped;
        draft.nodeId = curContent.scenes[clamped].startNode;
        draft.finished = false;
      });
    },
    [mutate],
  );

  const resetGame = useCallback(() => {
    stopPlayback();
    setAwaitingAdvance(false);
    pendingNextRef.current = null;
    clearPersistedState();
    const fresh = freshState(getBookContent(MAIN_BOOK_ID), MAIN_BOOK_ID);
    stateRef.current = fresh;
    persistState(fresh);
    setGameState(fresh);
    setHearts(fresh.hearts);
    setCombo(0);
    setBestCombo(0);
  }, []);

  return (
    <GameContext.Provider
      value={{
        ready,
        content,
        skillMax,
        state: gameState,
        hearts,
        nextHeartInMs,
        hideZh,
        toggleZh,
        setPlayerName,
        setEquippedTitle,
        flashback,
        transitionCard,
        dismissTransition,
        handleChoice,
        awaitingAdvance,
        confirmAdvance,
        answerFlashback,
        closeFlashback,
        startHeartRecoveryFlashback,
        startManualReview,
        resetGame,
        currentBookId,
        books,
        bookMeta,
        changeBook,
        jumpToScene,
        queueWordForReview,
        combo,
        bestCombo,
        flawlessPulse,
        newAchievementPulse,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
