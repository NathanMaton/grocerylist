import { doc, Firestore, runTransaction, serverTimestamp } from 'firebase/firestore';

type SourceStorage = Pick<Storage, 'getItem' | 'setItem'>;
export type InstallReferrer = { referrer: string; installBeginSeconds?: number };

const referrerKey = 'outOfBroccoli.installReferrer';
const recordedKey = (uid: string) => `outOfBroccoli.installSourceRecorded.${uid}`;

export function parseInstallReferrer({ referrer, installBeginSeconds }: InstallReferrer) {
  const params = new URLSearchParams(referrer);
  const source: Record<string, string | Date> = { utmSource: params.get('utm_source')?.slice(0, 100) || 'unknown' };
  for (const [name, field] of [['utm_medium', 'utmMedium'], ['utm_campaign', 'utmCampaign']]) {
    const value = params.get(name)?.slice(0, 100);
    if (value) source[field] = value;
  }
  if (installBeginSeconds) source.installBeginAt = new Date(installBeginSeconds * 1000);
  return source;
}

async function cachedReferrer(storage: SourceStorage, getReferrer: () => Promise<InstallReferrer>) {
  try {
    const cached = JSON.parse(storage.getItem(referrerKey) ?? 'null');
    if (typeof cached?.referrer === 'string') return cached as InstallReferrer;
  } catch {
    // Read it again below.
  }
  const referrer = await getReferrer();
  storage.setItem(referrerKey, JSON.stringify(referrer));
  return referrer;
}

// Saves where this device's install came from (e.g. utm_source=invite) on the user's private profile, once.
export async function recordInstallSource(db: Firestore, uid: string, storage: SourceStorage, getReferrer: () => Promise<InstallReferrer>) {
  if (storage.getItem(recordedKey(uid))) return;
  const source = parseInstallReferrer(await cachedReferrer(storage, getReferrer));
  const profile = doc(db, 'users', uid);
  const recorded = await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(profile);
    if (!snapshot.exists()) return false;
    if (!snapshot.data()?.installSource) {
      transaction.update(profile, { installSource: { ...source, recordedAt: serverTimestamp() } });
    }
    return true;
  });
  if (recorded) storage.setItem(recordedKey(uid), '1');
}
