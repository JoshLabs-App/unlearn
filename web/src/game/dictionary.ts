import { getWordDict } from './contentStore';

export function lookupWord(raw: string): { key: string; meaning: string } | null {
  const dict = getWordDict();
  const clean = raw.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '');
  if (!clean) return null;
  if (dict[clean]) return { key: clean, meaning: dict[clean] };
  const stripped = clean.replace(/'(s|re|ve|ll|d|m|t)$/, '');
  if (stripped && dict[stripped]) return { key: stripped, meaning: dict[stripped] };
  if (clean.endsWith('s') && dict[clean.slice(0, -1)]) {
    return { key: clean.slice(0, -1), meaning: dict[clean.slice(0, -1)] };
  }
  if (clean.endsWith('ed') && dict[clean.slice(0, -2)]) {
    return { key: clean.slice(0, -2), meaning: dict[clean.slice(0, -2)] };
  }
  if (clean.endsWith('ing') && dict[clean.slice(0, -3)]) {
    return { key: clean.slice(0, -3), meaning: dict[clean.slice(0, -3)] };
  }
  return null;
}
