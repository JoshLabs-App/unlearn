import { lookupWord } from '../game/dictionary';

interface WordTextProps {
  text: string;
  onWordPress: (word: string, meaning: string, sentence: string) => void;
}

export function WordText({ text, onWordPress }: WordTextProps) {
  const parts = text.split(/([A-Za-z']+)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (!/^[A-Za-z']+$/.test(part)) {
          return <span key={idx}>{part}</span>;
        }
        const hit = lookupWord(part);
        if (!hit) {
          return <span key={idx}>{part}</span>;
        }
        return (
          <span
            key={idx}
            className="word-token"
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onWordPress(hit.key, hit.meaning, text);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onWordPress(hit.key, hit.meaning, text);
              }
            }}
          >
            {part}
          </span>
        );
      })}
    </>
  );
}
