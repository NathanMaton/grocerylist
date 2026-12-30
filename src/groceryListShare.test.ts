import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatListForShare, shareListText } from './groceryListShare';
import type { GroceryItem } from './types/groceryTypes';

const { getPlatform, nativeShare } = vi.hoisted(() => ({
  getPlatform: vi.fn(),
  nativeShare: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform } }));
vi.mock('@capacitor/share', () => ({ Share: { share: nativeShare } }));

const apples: GroceryItem = { id: '1', name: 'Apples', checked: false };
const milk: GroceryItem = { id: '2', name: 'Milk', checked: false };
const text = 'Weekly shop\n\n- Apples\n\nMade with Out of Broccoli: https://play.google.com/store/apps/details?id=com.nathanmaton.grocerylist';

describe('formatListForShare', () => {
  it('includes the list name, one line per item, and the Play Store footer', () => {
    expect(formatListForShare('Weekly shop', [apples, milk])).toBe(text.replace('- Apples', '- Apples\n- Milk'));
  });

  it('omits checked items and includes quantities, units, and notes when present', () => {
    expect(formatListForShare('Weekly shop', [
      { ...milk, checked: true },
      { ...apples, quantity: '2', unit: 'lb', note: 'Granny Smith' },
    ])).toBe(text.replace('- Apples', '- Apples — 2 lb (Granny Smith)'));
  });

  it('returns no text for empty and all-checked lists', () => {
    expect(formatListForShare('Weekly shop', [])).toBe('');
    expect(formatListForShare('Weekly shop', [{ ...apples, checked: true }])).toBe('');
  });
});

describe('shareListText', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getPlatform.mockReturnValue('web');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends only plain text to the Android share sheet', async () => {
    getPlatform.mockReturnValue('android');
    await expect(shareListText(text)).resolves.toBe('shared');
    expect(nativeShare).toHaveBeenCalledWith({ text });
  });

  it('treats dismissal of the Android chooser as cancellation', async () => {
    getPlatform.mockReturnValue('android');
    nativeShare.mockRejectedValue(new Error('Share canceled'));
    await expect(shareListText(text)).resolves.toBe('canceled');
  });

  it('passes a custom chooser title without adding a subject to the shared text', async () => {
    getPlatform.mockReturnValue('android');
    await expect(shareListText(text, 'Share Out of Broccoli')).resolves.toBe('shared');
    expect(nativeShare).toHaveBeenCalledWith({ text, dialogTitle: 'Share Out of Broccoli' });
  });

  it('uses the browser share sheet when available', async () => {
    const share = vi.fn();
    const canShare = vi.fn().mockReturnValue(true);
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { share, canShare, clipboard: { writeText } });
    await expect(shareListText(text)).resolves.toBe('shared');
    expect(canShare).toHaveBeenCalledWith({ text });
    expect(share).toHaveBeenCalledWith({ text });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies to the clipboard when the browser does not support sharing text', async () => {
    const share = vi.fn();
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { share, canShare: () => false, clipboard: { writeText } });
    await expect(shareListText(text)).resolves.toBe('copied');
    expect(share).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith(text);
  });

  it('copies to the clipboard when the browser share API is absent', async () => {
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(shareListText(text)).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith(text);
  });

  it('does not copy text after the user cancels a browser share', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('Dismissed', 'AbortError'));
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { share, clipboard: { writeText } });
    await expect(shareListText(text)).resolves.toBe('canceled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('reports a native share failure', async () => {
    getPlatform.mockReturnValue('android');
    const failure = new Error('Share failed');
    nativeShare.mockRejectedValue(failure);
    await expect(shareListText(text)).rejects.toBe(failure);
  });

  it('reports a browser share failure', async () => {
    const failure = new Error('Share failed');
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(failure) });
    await expect(shareListText(text)).rejects.toBe(failure);
  });

  it('reports an unavailable or rejected clipboard fallback', async () => {
    vi.stubGlobal('navigator', {});
    await expect(shareListText(text)).rejects.toThrow('Text sharing is unavailable.');

    const failure = new Error('Clipboard permission denied');
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(failure) } });
    await expect(shareListText(text)).rejects.toBe(failure);
  });
});
