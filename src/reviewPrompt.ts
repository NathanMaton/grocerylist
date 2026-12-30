type ReviewStorage = Pick<Storage, 'getItem' | 'setItem'>;

const key = 'outOfBroccoli.reviewPrompt';

function wasPrompted(saved: string | null) {
  try {
    return Number.isFinite(JSON.parse(saved ?? '{}')?.lastPromptAt);
  } catch {
    return false;
  }
}

function recordFirstPrompt(storage: ReviewStorage, now = Date.now()) {
  try {
    if (wasPrompted(storage.getItem(key))) return false;
    storage.setItem(key, JSON.stringify({ lastPromptAt: now }));
    return true;
  } catch {
    return false;
  }
}

export const recordCompletedTrip = recordFirstPrompt;
export const recordSharedList = recordFirstPrompt;
