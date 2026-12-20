export type LeafType = 'blonde' | 'dark' | 'herbal' | 'other';
export type StashMode = 'checkmark' | 'grams';
export type AlarmTone = 'classic' | 'chime' | 'pulse';
export type SyncProviderType = 'none' | 'webdav' | 'gdrive' | 'localfile';

export interface FriendRating {
  author: string;
  rating: number;
  notes?: string;
  importedAt: string;
}

export interface Tobacco {
  id: string;
  brand: string;
  flavor: string;
  line?: string;
  leafType?: LeafType;
  rating: number; // 0 = unrated, 0.5..10
  strength?: number; // 1..5
  heatResistance?: number; // 1..5
  tags: string[];
  notes: string;
  inStash: boolean;
  grams: number;
  friendRatings?: FriendRating[];
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface MixIngredient {
  tobaccoId?: string;
  brand: string;
  flavor: string;
  percentage: number;
}

export interface Mix {
  id: string;
  name: string;
  ingredients: MixIngredient[];
  rating: number; // 0 = unrated, 0.5..10
  tags: string[];
  notes: string;
  bowl?: string;
  pack?: string;
  coals?: string;
  createdBy?: string;
  friendRatings?: FriendRating[];
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface TimerStep {
  id: string;
  label: string;
  durationSeconds: number;
  loop: boolean;
  /** Steps that start in parallel when this step is acknowledged */
  nextSteps?: TimerStep[];
}

export interface TimerPreset {
  id: string;
  name: string;
  steps: TimerStep[];
  /** @deprecated Legacy flat/single-step fields kept for migration */
  category?: string;
  durationSeconds?: number;
  autoRestartOnAck?: boolean;
  nextPresetId?: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface WebDavConfig {
  url: string;
  username: string;
  password: string;
  filePath: string;
}

export interface GoogleDriveConfig {
  clientId: string;
  fileName: string;
}

export interface AppSettings {
  stashMode: StashMode;
  lowStockGrams: number;
  authorName: string;
  alarmTone: AlarmTone;
  alarmVolume: number;
  keepScreenAwake: boolean;
  autoSyncEnabled: boolean;
  syncProvider: SyncProviderType;
  webdav?: WebDavConfig;
  gdrive?: GoogleDriveConfig;
  updatedAt: string;
}

export interface ShishaData {
  schemaVersion: 1;
  exportedAt?: string;
  exportedBy?: string;
  tobaccos: Tobacco[];
  mixes: Mix[];
  timerPresets: TimerPreset[];
  settings: AppSettings;
}

export interface ExportBundle {
  schemaVersion: 1;
  bundleType: 'shisha-share';
  exportedAt: string;
  author: string;
  tobaccos: Tobacco[];
  mixes: Mix[];
}

export type ImportStrategy = 'friend-ratings' | 'merge-keep-mine' | 'merge-overwrite';
