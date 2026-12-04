import { Capacitor } from '@capacitor/core';
import { getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
} from 'firebase/auth';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: vi.fn() } }));
vi.mock('firebase/app', () => {
  const app = {};
  return { getApp: () => app, initializeApp: () => app };
});
vi.mock('firebase/auth', () => ({
  browserLocalPersistence: Symbol('localStorage'),
  browserSessionPersistence: Symbol('sessionStorage'),
  indexedDBLocalPersistence: Symbol('indexedDB'),
  getAuth: vi.fn(),
  initializeAuth: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  initializeFirestore: vi.fn(),
  persistentLocalCache: vi.fn(),
  persistentMultipleTabManager: vi.fn(),
}));
vi.mock('firebase/storage', () => ({ getStorage: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

it('keeps Firebase session persistence on Android without the popup resolver', async () => {
  vi.mocked(Capacitor.getPlatform).mockReturnValue('android');
  await import('./firebase');
  expect(initializeAuth).toHaveBeenCalledWith(getApp(), {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
  });
  expect(getAuth).not.toHaveBeenCalled();
});

it('preserves the default browser Auth resolver for web sign-in', async () => {
  vi.mocked(Capacitor.getPlatform).mockReturnValue('web');
  await import('./firebase');
  expect(getAuth).toHaveBeenCalledWith(getApp());
  expect(initializeAuth).not.toHaveBeenCalled();
});
