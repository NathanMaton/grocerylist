import { Capacitor, registerPlugin } from '@capacitor/core';
import { db } from './firebase';
import { InstallReferrer, recordInstallSource } from './installSource';
import { recordCompletedTrip, recordLaunch } from './reviewPrompt';

interface PlayStorePlugin {
  requestReview(): Promise<void>;
  getInstallReferrer(): Promise<InstallReferrer>;
  openListing(options: { url: string }): Promise<void>;
}

export const PlayStore = registerPlugin<PlayStorePlugin>('PlayStore');
const android = () => Capacitor.getPlatform() === 'android';

export function recordAppLaunch() {
  if (android()) recordLaunch(window.localStorage);
}

export function reviewAfterCompletedTrip() {
  if (android() && recordCompletedTrip(window.localStorage)) {
    void PlayStore.requestReview().catch(() => undefined);
  }
}

export function trackInstallSource(uid: string) {
  if (!android()) return Promise.resolve();
  return recordInstallSource(db, uid, window.localStorage, () => PlayStore.getInstallReferrer());
}
