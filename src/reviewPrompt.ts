type ReviewStorage = Pick<Storage, 'getItem' | 'setItem'>;
type ReviewState = { launches: number; trips: number; lastTripAt?: number; lastPromptAt?: number };

const key = 'outOfBroccoli.reviewPrompt';
const hour = 60 * 60 * 1000;
export const tripsBeforeReview = 3;
export const reviewInterval = 90 * 24 * hour;
export const minimumTripGap = hour;

function readState(storage: ReviewStorage): ReviewState {
  try {
    const state = JSON.parse(storage.getItem(key) ?? '{}');
    return {
      launches: Number.isFinite(state.launches) ? state.launches : 0,
      trips: Number.isFinite(state.trips) ? state.trips : 0,
      lastTripAt: Number.isFinite(state.lastTripAt) ? state.lastTripAt : undefined,
      lastPromptAt: Number.isFinite(state.lastPromptAt) ? state.lastPromptAt : undefined,
    };
  } catch {
    return { launches: 0, trips: 0 };
  }
}

const saveState = (storage: ReviewStorage, state: ReviewState) => storage.setItem(key, JSON.stringify(state));

export function recordLaunch(storage: ReviewStorage) {
  const state = readState(storage);
  saveState(storage, { ...state, launches: state.launches + 1 });
}

// Returns true when the review prompt should be shown for this completed trip.
export function recordCompletedTrip(storage: ReviewStorage, now = Date.now()) {
  const state = readState(storage);
  if (state.lastTripAt !== undefined && now - state.lastTripAt < minimumTripGap) return false;
  const next = { ...state, trips: state.trips + 1, lastTripAt: now };
  const due = next.launches > 1
    && next.trips >= tripsBeforeReview
    && (next.lastPromptAt === undefined || now - next.lastPromptAt >= reviewInterval);
  saveState(storage, due ? { ...next, lastPromptAt: now } : next);
  return due;
}
