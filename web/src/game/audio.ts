import { remoteAudioUrl, remoteWordAudioUrl } from './contentStore';

let currentAudio: HTMLAudioElement | null = null;
let currentToken = 0;

export function stopPlayback(): void {
  currentToken++;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch {
      /* ignore */
    }
    currentAudio = null;
  }
}

function playUrl(url: string, token: number): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    currentAudio = audio;
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (currentAudio === audio) currentAudio = null;
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), 18000);
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    if (token !== currentToken) {
      finish(false);
      return;
    }
    void audio.play().catch(() => finish(false));
  });
}

export async function playLine(text: string): Promise<boolean> {
  const url = remoteAudioUrl(text);
  stopPlayback();
  if (!url) return false;
  return playUrl(url, currentToken);
}

export async function playWord(word: string): Promise<void> {
  const url = remoteWordAudioUrl(word);
  stopPlayback();
  if (!url) return;
  await playUrl(url, currentToken);
}
