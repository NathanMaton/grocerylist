import { catalog } from './groceryCatalog';

type History = { name: string; count: number }[];

export const itemKey = (name: string) => name.trim().toLowerCase();
const units = 'lbs?|pounds?|oz|ounces?|kgs?|kilograms?|g|grams?|ml|milliliters?|l|liters?|cups?|tbsp|tsp|gallons?|quarts?|pints?|cans?|bags?|boxes?|packs?|bottles?|dozen|bunch(?:es)?';
const quantityPattern = /^(\d+ \d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(\s+|(?=[a-z]))(.+)$/i;
const unitPattern = new RegExp(`^(${units})\\s+(.+)$`, 'i');

export function parseItem(input: string) {
  const text = input.trim();
  const match = quantityPattern.exec(text);
  if (!match) return { name: text };
  const [, quantity, separator, rest] = match;
  const unit = unitPattern.exec(rest);
  if (unit) return { name: unit[2], quantity, unit: unit[1].toLowerCase() };
  if (!separator || /^\d/.test(rest)) return { name: text };
  return { name: rest, quantity };
}

const historyKey = (uid: string) => `grocery-history:${uid}`;

export function readHistory(storage: Pick<Storage, 'getItem'>, uid: string): History {
  try {
    const entries = JSON.parse(storage.getItem(historyKey(uid)) ?? '[]');
    return Array.isArray(entries) ? entries.filter(entry =>
      typeof entry?.name === 'string' && itemKey(entry.name) &&
      Number.isInteger(entry.count) && entry.count > 0
    ) : [];
  } catch {
    return [];
  }
}

export function recordHistory(history: History, names: string[]): History {
  return names.reduce((entries, name) => {
    const key = itemKey(name);
    const count = entries.find(item => itemKey(item.name) === key)?.count ?? 0;
    return [{ name, count: count + 1 }, ...entries.filter(item => itemKey(item.name) !== key)].slice(0, 100);
  }, history);
}

export function saveHistory(storage: Pick<Storage, 'setItem'>, uid: string, history: History) {
  try {
    storage.setItem(historyKey(uid), JSON.stringify(history));
  } catch {
    // Keep suggestions available in memory when storage is disabled or full.
  }
}

export function frequentItems(history: History) {
  return [...history].filter(item => item.count > 1).sort((a, b) => b.count - a.count).slice(0, 5);
}

export function findSuggestions(input: string, history: History) {
  const term = itemKey(parseItem(input).name);
  if (!term) return [];
  const options = new Map<string, { name: string; category: string }>();
  for (const { name } of history) options.set(itemKey(name), { name, category: 'Previously added' });
  for (const item of catalog) {
    if (!options.has(itemKey(item.name))) options.set(itemKey(item.name), item);
  }
  return [...options.values()]
    .filter(item => itemKey(item.name).includes(term))
    .sort((a, b) => Number(itemKey(b.name).startsWith(term)) - Number(itemKey(a.name).startsWith(term)))
    .slice(0, 6);
}

export function missingStaples(names: readonly string[], items: { name: string; checked: boolean }[]) {
  const pending = new Set(items.filter(item => !item.checked).map(item => itemKey(item.name)));
  return names.filter(name => {
    const key = itemKey(name);
    if (!key || pending.has(key)) return false;
    pending.add(key);
    return true;
  });
}

const conjunctionKey = (name: string) => itemKey(name).replace(/\s*&\s*/g, ' and ').replace(/\s+/g, ' ');
const compoundItems = new Set(catalog.map(item => conjunctionKey(item.name)).filter(name => name.includes(' and ')));

export function splitVoiceItems(transcript: string) {
  const phrases: string[] = [];
  let startOfPhrase = 0;
  for (let i = 0; i < transcript.length; i++) {
    const character = transcript[i];
    if (character !== ',' && character !== ';' && character !== '\n') continue;
    if (character === ',' && /\d/.test(transcript.charAt(i - 1)) && /\d/.test(transcript.charAt(i + 1))) continue;
    phrases.push(transcript.slice(startOfPhrase, i));
    startOfPhrase = i + 1;
  }
  phrases.push(transcript.slice(startOfPhrase));
  return phrases.flatMap(phrase => {
    const parts = phrase.trim().split(/(\s+\band\b\s+)/i);
    const items: string[] = [];
    for (let start = 0; start < parts.length; start += 2) {
      let name = parts[start];
      for (let end = parts.length - 1; end > start; end -= 2) {
        const candidate = parts.slice(start, end + 1).join('');
        if (compoundItems.has(conjunctionKey(parseItem(candidate).name))) {
          name = candidate;
          start = end;
          break;
        }
      }
      if (name) items.push(name);
    }
    return items;
  });
}
