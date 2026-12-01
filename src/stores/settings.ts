/**
 * User settings, persisted synchronously to `expo-sqlite/kv-store` so they are
 * available on the first render.
 */
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import type { ContentLanguage } from '@/domain/content/schema';
import { isWithin, toDayKey, type DayKey, type DayRange } from '@/lib/day';

const kvStorage: StateStorage = {
  getItem: (key) => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
  removeItem: (key) => {
    Storage.removeItemSync(key);
  },
};

/** Light or dark interface; "system" follows the phone. */
export type AppearancePreference = 'system' | 'light' | 'dark';

export interface SettingsState {
  /** Expected TG LAWCET exam day; update when the official notification is out. */
  examDate: DayKey;
  contentLanguage: ContentLanguage;
  appearance: AppearancePreference;
  targetScore: number;
  gamificationEnabled: boolean;
  askConfidence: boolean;
  boardModeRanges: DayRange[];
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  lastSyncAt: number | null;
  /** "New content" push notifications from the backend. */
  pushEnabled: boolean;
  pushToken: string | null;
}

interface SettingsActions {
  update: (patch: Partial<SettingsState>) => void;
  startBoardMode: (end: DayKey, today?: DayKey) => void;
  endBoardMode: (today?: DayKey) => void;
}

export const DEFAULT_SETTINGS: SettingsState = {
  examDate: '2027-05-18',
  contentLanguage: 'en',
  appearance: 'system',
  targetScore: 85,
  gamificationEnabled: true,
  askConfidence: true,
  boardModeRanges: [],
  reminderEnabled: false,
  reminderHour: 19,
  reminderMinute: 0,
  lastSyncAt: null,
  pushEnabled: false,
  pushToken: null,
};

export const useSettings = create<SettingsState & SettingsActions>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      startBoardMode: (end, today = toDayKey()) =>
        set({
          boardModeRanges: [...get().boardModeRanges.filter((r) => r.end < today), { start: today, end }],
        }),
      endBoardMode: (today = toDayKey()) =>
        set({
          boardModeRanges: get().boardModeRanges.map((r) => (isWithin(today, r) ? { ...r, end: today } : r)),
        }),
    }),
    {
      name: 'lawprep.settings',
      version: 2,
      // v2: the app is TG LAWCET only, so the exam-profile choice was removed.
      migrate: (persisted) => {
        const { examProfileId: _p, ...rest } = (persisted ?? {}) as Record<string, unknown>;
        return rest as unknown as SettingsState & SettingsActions;
      },
      storage: createJSONStorage(() => kvStorage),
      partialize: ({ update: _u, startBoardMode: _s, endBoardMode: _e, ...state }) => state,
    },
  ),
);

/** Board-exam mode is active today. */
export function isBoardModeActive(ranges: readonly DayRange[], today: DayKey = toDayKey()) {
  return ranges.some((r) => isWithin(today, r));
}

/** Non-hook access for services. */
export const getSettings = () => useSettings.getState();
