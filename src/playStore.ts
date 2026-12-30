import { Capacitor, registerPlugin } from '@capacitor/core';
import { db } from './firebase';
import { InstallReferrer, recordInstallSource } from './installSource';
import { recordCompletedTrip, recordSharedList } from './reviewPrompt';

interface PlayStorePlugin {
  requestReview(): Promise<void>;
  getInstallReferrer(): Promise<InstallReferrer>;
  openListing(options: { url: string }): Promise<void>;
}

export const PlayStore = registerPlugin<PlayStorePlugin>('PlayStore');
const android = () => Capacitor.getPlatform() === 'android';

function requestReviewAfter(record: typeof recordCompletedTrip) {
  if (!android()) return;
  try {
    if (record(window.localStorage)) {
      void PlayStore.requestReview().catch(() => undefined);
    }
  } catch {
    return;
  }
}

export function reviewAfterCompletedTrip() {
  requestReviewAfter(recordCompletedTrip);
}

export function reviewAfterSharedList() {
  requestReviewAfter(recordSharedList);
}

export function trackInstallSource(uid: string) {
  if (!android()) return Promise.resolve();
  return recordInstallSource(db, uid, window.localStorage, () => PlayStore.getInstallReferrer());
}
