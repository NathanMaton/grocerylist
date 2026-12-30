import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crossPromoApps, openAppListing, OOB_SHARE_TEXT, OOB_SHARE_TITLE } from './crossPromo';

const { getPlatform, openListing } = vi.hoisted(() => ({
  getPlatform: vi.fn(),
  openListing: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform } }));
vi.mock('./playStore', () => ({ PlayStore: { openListing } }));

describe('cross promotion', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('promotes only the other two apps using their custom listings', () => {
    expect(crossPromoApps).toEqual([
      {
        name: 'Health Tracker',
        description: 'Plan your week, log runs and lifts, and track training load and shoe mileage.',
        url: 'https://play.google.com/store/apps/details?id=com.nathanmaton.healthtracker&listing=run-and-lift',
      },
      {
        name: 'JustRecord',
        description: 'Simple voice recorder that keeps memos on your phone. No internet permission, no account, no ads.',
        url: 'https://play.google.com/store/apps/details?id=com.nathanmaton.justrecord&listing=offline-private',
      },
    ]);
  });

  it('shares fixed copy with only the plain Out of Broccoli listing', () => {
    expect(OOB_SHARE_TITLE).toBe('Share Out of Broccoli');
    expect(OOB_SHARE_TEXT).toBe("I use Out of Broccoli for our shared grocery list. It's free with no ads: https://play.google.com/store/apps/details?id=com.nathanmaton.grocerylist");
  });

  it('opens the custom listing natively on Android', async () => {
    getPlatform.mockReturnValue('android');
    const { url } = crossPromoApps[0];
    await openAppListing(url);
    expect(openListing).toHaveBeenCalledWith({ url });
  });

  it('opens a new tab without exposing the opener on web', async () => {
    getPlatform.mockReturnValue('web');
    const open = vi.fn().mockReturnValue(null);
    vi.stubGlobal('window', { open });
    const { url } = crossPromoApps[1];
    await openAppListing(url);
    expect(open).toHaveBeenCalledWith(url, '_blank', 'noopener');
    expect(openListing).not.toHaveBeenCalled();
  });

  it('reports a failed native handoff to the caller', async () => {
    getPlatform.mockReturnValue('android');
    const error = new Error('Google Play and a web browser are unavailable');
    openListing.mockRejectedValue(error);
    await expect(openAppListing(crossPromoApps[0].url)).rejects.toBe(error);
  });
});
