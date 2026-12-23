'use client';

import { createPersistedStore } from './create-store';

export type ThemeMode = 'system' | 'light' | 'dark';
export type NoteLabels = 'none' | 'letters' | 'solfege';
export type PlaybackSource = 'mix' | 'original' | 'piano';
export type HandFilter = 'both' | 'L' | 'R';
/** 'piano': accurate piano model (slower). 'basic': Basic Pitch, quick and instrument-agnostic. */
export type EngineChoice = 'piano' | 'basic';

export interface Settings {
  themeMode: ThemeMode;
  noteLabels: NoteLabels;
  /** Default speed for new sessions (0.25 – 1.5). */
  defaultSpeed: number;
  playbackSource: PlaybackSource;
  /** Falling-notes look-ahead in seconds (zoom). */
  rollWindow: number;
  notifyOnComplete: boolean;
  practiceReminder: boolean;
  reminderHour: number;
  reminderMinute: number;
  haptics: boolean;
  onboarded: boolean;
  toursSeen: string[];
  /** Number of completed transcriptions – used for gentle prompts. */
  transcriptions: number;
  engine: EngineChoice;
}

export const DEFAULT_SETTINGS: Settings = {
  themeMode: 'system',
  noteLabels: 'letters',
  defaultSpeed: 1,
  playbackSource: 'mix',
  rollWindow: 3,
  notifyOnComplete: true,
  practiceReminder: false,
  reminderHour: 19,
  reminderMinute: 0,
  haptics: true,
  onboarded: false,
  toursSeen: [],
  transcriptions: 0,
  engine: 'piano',
};

export const settingsStore = createPersistedStore<Settings>('earworm.settings.v1', DEFAULT_SETTINGS);

export function useSettings<S>(selector: (s: Settings) => S): S {
  return settingsStore.useSelect(selector);
}

export function markTourSeen(id: string) {
  settingsStore.set((s) => (s.toursSeen.includes(id) ? s : { ...s, toursSeen: [...s.toursSeen, id] }));
}

export function resetTours() {
  settingsStore.set({ toursSeen: [] });
}
