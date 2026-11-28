import { MAX_HEARTS } from './hearts';
import { generateDefaultNickname } from './nickname';
import type { BookProgress, GameContent, GameState } from './types';

export const SAVE_KEY = 'eng-rpg-london-day1';
export const MAIN_BOOK_ID = 'a-decade-apart';

export function extractBookProgress(state: GameState): BookProgress {
  return {
    sceneIndex: state.sceneIndex,
    nodeId: state.nodeId,
    skills: state.skills,
    learnedVocab: state.learnedVocab,
    reviewQueue: state.reviewQueue,
    finished: state.finished,
    flawlessScenes: state.flawlessScenes,
  };
}

export function freshBookProgress(content: GameContent): BookProgress {
  const skills: Record<string, number> = {};
  for (const key of Object.keys(content.skillMeta)) skills[key] = 0;
  return {
    sceneIndex: 0,
    nodeId: content.scenes[0].startNode,
    skills,
    learnedVocab: [],
    reviewQueue: [],
    finished: false,
    flawlessScenes: 0,
  };
}

export function switchBook(state: GameState, toBookId: string, toContent: GameContent): GameState {
  if (toBookId === state.currentBookId) return state;
  const books = { ...state.books, [state.currentBookId]: extractBookProgress(state) };
  const target = books[toBookId] ?? freshBookProgress(toContent);
  delete books[toBookId];
  return {
    ...state,
    ...target,
    currentBookId: toBookId,
    books,
  };
}

export function freshState(content: GameContent, bookId: string = MAIN_BOOK_ID): GameState {
  const skills: Record<string, number> = {};
  for (const key of Object.keys(content.skillMeta)) skills[key] = 0;
  return {
    currentBookId: bookId,
    books: {},
    sceneIndex: 0,
    nodeId: content.scenes[0].startNode,
    skills,
    learnedVocab: [],
    reviewQueue: [],
    finished: false,
    lastActiveAt: Date.now(),
    streak: 0,
    lastStreakDate: null,
    dailyCorrectCount: 0,
    dailyCorrectDate: null,
    hearts: MAX_HEARTS,
    lastHeartAt: Date.now(),
    playerName: generateDefaultNickname(),
    equippedTitle: null,
    unlockedAchievements: [],
    streakFreezes: 0,
    allTimeBestCombo: 0,
    flawlessScenes: 0,
    confirmedWords: [],
  };
}

export function normalizeState(
  parsed: Partial<GameState>,
  getContent: (bookId: string) => GameContent,
): GameState {
  let bookId = parsed.currentBookId ?? MAIN_BOOK_ID;
  let content = getContent(bookId);
  if (!content || !Array.isArray(content.scenes) || content.scenes.length === 0 || !content.skillMeta) {
    bookId = MAIN_BOOK_ID;
    content = getContent(MAIN_BOOK_ID);
  }
  const fresh = freshState(content, bookId);
  const merged: GameState = {
    ...fresh,
    ...parsed,
    currentBookId: bookId,
    books: parsed.books ?? {},
    skills: { ...fresh.skills, ...parsed.skills },
  };
  if (merged.books[bookId]) {
    const rest = { ...merged.books };
    delete rest[bookId];
    merged.books = rest;
  }
  if (merged.sceneIndex < 0 || merged.sceneIndex >= content.scenes.length) {
    merged.sceneIndex = content.scenes.length - 1;
    merged.nodeId = content.scenes[merged.sceneIndex].startNode;
  } else if (!content.scenes[merged.sceneIndex].nodes[merged.nodeId]) {
    merged.nodeId = content.scenes[merged.sceneIndex].startNode;
  }
  if (!merged.playerName) {
    merged.playerName = generateDefaultNickname();
  }
  return merged;
}

export function loadState(getContent: (bookId: string) => GameContent): GameState {
  const fallback = () => freshState(getContent(MAIN_BOOK_ID), MAIN_BOOK_ID);
  let parsed: Partial<GameState> | null = null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fallback();
    parsed = JSON.parse(raw) as Partial<GameState>;
  } catch {
    return fallback();
  }
  if (!parsed || !parsed.skills) return fallback();
  try {
    return normalizeState(parsed, getContent);
  } catch {
    try {
      return normalizeState({ ...parsed, currentBookId: MAIN_BOOK_ID }, getContent);
    } catch {
      return fallback();
    }
  }
}

export function persistState(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota errors */
  }
}

export function clearPersistedState(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state));
}
