import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import type { GroceryItem } from './types/groceryTypes';

const footer = 'Made with Out of Broccoli: https://play.google.com/store/apps/details?id=com.nathanmaton.grocerylist';

export function formatListForShare(listName: string, items: readonly GroceryItem[]) {
  const lines = items.filter(item => item.checked === false).map(({ name, quantity, unit, note }) => {
    const amount = [quantity, unit].filter(Boolean).join(' ');
    return `- ${name}${amount ? ` — ${amount}` : ''}${note ? ` (${note})` : ''}`;
  });
  if (!lines.length) return '';
  return [listName, lines.join('\n'), footer].join('\n\n');
}

export async function shareListText(text: string, dialogTitle?: string) {
  if (Capacitor.getPlatform() === 'android') {
    try {
      await Share.share(dialogTitle ? { text, dialogTitle } : { text });
    } catch (error) {
      if (error instanceof Error && error.message === 'Share canceled') return 'canceled';
      throw error;
    }
  } else if (navigator.share && (!navigator.canShare || navigator.canShare({ text }))) {
    try {
      await navigator.share({ text });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'canceled';
      throw error;
    }
  } else {
    if (!navigator.clipboard?.writeText) throw new Error('Text sharing is unavailable.');
    await navigator.clipboard.writeText(text);
    return 'copied';
  }
  return 'shared';
}
