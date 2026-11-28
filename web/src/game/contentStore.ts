import type { GameContent } from './types';

export const MAIN_BOOK_ID = 'a-decade-apart';
export const AUDIO_R2_BASE = 'https://pub-4fe761ea13094f5daf3edbaf403234ce.r2.dev/';

export interface BookChapter {
  index: number;
  title: string;
  subtitle: string;
  startScene: number;
  sceneCount: number;
}

export interface BookMeta {
  id: string;
  title: string;
  titleEn: string;
  minLevel: string;
  basedOn: string | null;
  chapters: number;
  scenes: number;
  emoji: string;
  blurb: string;
  tag: string;
  outro: string;
  chapterList: BookChapter[];
  serial: boolean;
  kind: 'story' | 'reading';
}

interface RawBookIndexEntry {
  id: string;
  title: string;
  titleEn: string;
  minLevel: string;
  basedOn: string | null;
  chapters: number;
  scenes: number;
  kind?: 'story' | 'reading';
}

const PRESENTATION: Record<
  string,
  { emoji: string; tag: string; blurb: string; outro: string; serial: boolean }
> = {
  'baker-street': {
    emoji: '🔍',
    serial: false,
    tag: '第二部 · A2 起步',
    blurb:
      '1881 年的伦敦。你是刚从战场退伍的华生医生，在贝克街遇见一个能一眼看穿你的人。一章一个案子，从哪一章读起都行。',
    outro:
      '又一个案子结了。你从一个刚退伍、连住处都没有的军医，变成了那个能跟上他推理的人。楼下门房捧着一顶旧帽子和一只鹅在等着，下一章就从那只鹅开始。',
  },
};

let mainContentCache: GameContent | null = null;
const bookContentCache = new Map<string, GameContent>();
let booksMetaCache: BookMeta[] = [];
let wordDictCache: Record<string, string> = {};
let remoteAudioCache: Record<string, string> = {};
let wordAudioCache: Record<string, string> = {};
let initPromise: Promise<void> | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`load_failed:${url}:${res.status}`);
  return (await res.json()) as T;
}

export function initContentStore(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const [mainContent, bookIndex, bakerStreet, wordDict, remoteAudio, wordAudio] = await Promise.all([
      fetchJson<GameContent>('/data/game-content.json'),
      fetchJson<RawBookIndexEntry[]>('/data/books/index.json'),
      fetchJson<GameContent & { chapters?: BookChapter[] }>('/data/books/baker-street.json'),
      fetchJson<Record<string, string>>('/data/word-dict.json'),
      fetchJson<Record<string, string>>('/data/remote-audio-manifest.json'),
      fetchJson<Record<string, string>>('/data/word-audio-manifest.json'),
    ]);

    mainContentCache = mainContent;
    bookContentCache.set(MAIN_BOOK_ID, mainContent);
    bookContentCache.set('baker-street', bakerStreet);
    wordDictCache = wordDict;
    remoteAudioCache = remoteAudio;
    wordAudioCache = wordAudio;

    const mainBook: BookMeta = {
      id: MAIN_BOOK_ID,
      title: '十年之约',
      titleEn: 'A Decade Apart',
      minLevel: 'A1',
      basedOn: null,
      chapters: 95,
      scenes: mainContent.scenes.length,
      emoji: '💌',
      serial: true,
      kind: 'story',
      chapterList: [],
      tag: '第一部 · A1 起步',
      blurb:
        '十年前的一封信、一个旧地址。你落地多伦多，从海关的第一句对话开始，一路找到那个等着被找到的人。',
      outro:
        '十年之约已经走完。你在多伦多的故事告一段落，随时可以回头重温，或者打开书架上的下一本书。',
    };

    const extraBooks: BookMeta[] = bookIndex
      .filter((b) => bookContentCache.has(b.id))
      .map((b) => {
        const content = bookContentCache.get(b.id) as (GameContent & { chapters?: BookChapter[] }) | undefined;
        const pres = PRESENTATION[b.id];
        return {
          ...b,
          kind: b.kind ?? 'story',
          emoji: pres?.emoji ?? '📖',
          tag: pres?.tag ?? `${b.minLevel} 起步`,
          blurb: pres?.blurb ?? '',
          outro: pres?.outro ?? '这一段读完了。下一章还在写，先回书架看看别的。',
          serial: pres?.serial ?? true,
          chapterList: content?.chapters ?? [],
        };
      });

    booksMetaCache = [mainBook, ...extraBooks];
  })();
  return initPromise;
}

export function getBooks(): BookMeta[] {
  return booksMetaCache;
}

export function getBookMeta(id: string): BookMeta {
  return booksMetaCache.find((b) => b.id === id) ?? booksMetaCache[0];
}

export function getBookContent(id: string): GameContent {
  return bookContentCache.get(id) ?? (mainContentCache as GameContent);
}

export function getWordDict(): Record<string, string> {
  return wordDictCache;
}

function toRemoteUrl(relPath: string): string {
  return AUDIO_R2_BASE + relPath.replace(/^content\//, '');
}

export function remoteAudioUrl(text: string): string | null {
  const rel = remoteAudioCache[text];
  return rel ? toRemoteUrl(rel) : null;
}

export function remoteWordAudioUrl(word: string): string | null {
  const rel = wordAudioCache[word.toLowerCase()];
  return rel ? toRemoteUrl(rel) : null;
}
