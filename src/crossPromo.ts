import { Capacitor } from '@capacitor/core';
import { PlayStore } from './playStore';

export const OOB_SHARE_TITLE = 'Share Out of Broccoli';
export const OOB_SHARE_TEXT = "I use Out of Broccoli for our shared grocery list. It's free with no ads: https://play.google.com/store/apps/details?id=com.nathanmaton.grocerylist";

export const crossPromoApps = [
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
] as const;

export async function openAppListing(url: string) {
  if (Capacitor.getPlatform() === 'android') {
    await PlayStore.openListing({ url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
}
