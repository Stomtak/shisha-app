export type LeafType = 'blonde' | 'dark' | 'herbal' | 'other';
export type StashMode = 'checkmark' | 'grams';
export type AlarmTone = 'classic' | 'chime' | 'pulse' | 'custom';
export type RatingScale = 'ten' | 'stars' | 'percent';
export type Packing = 'mixed' | 'layers' | 'sections';
export type SyncProviderType = 'none' | 'webdav' | 'gdrive' | 'localfile';

export interface FriendRating {
  author: string;
  rating: number;
  notes?: string;
  importedAt: string;
}

/** Separate 0.5..10 scores next to the overall rating */
export interface SubRatings {
  taste?: number;
  smoke?: number;
  longevity?: number;
  aroma?: number;
}

/** device id -> [number of changes, grams added minus grams taken] */
export type GramsParts = Record<string, [count: number, grams: number]>;

export interface RatingEntry {
  rating: number;
  at: string;
}

/** Which photo belongs to a tobacco. The picture is stored separately; an empty id means it was removed. */
export interface PhotoMark {
  id: string;
  at: string;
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
  subRatings?: SubRatings;
  /** Every rating so far, oldest first, once it has changed at least once */
  ratingHistory?: RatingEntry[];
  buyAgain?: boolean;
  /** Wants to try it: no rating and nothing in the stash yet */
  wishlist?: boolean;
  pinned?: boolean;
  barcodes?: string[];
  photo?: PhotoMark;
  /** Grams split by the device that changed them, for syncing. Always adds up to `grams`. */
  gramsParts?: GramsParts;
  /** YYYY-MM-DD */
  openedAt?: string;
  packPrice?: number;
  packGrams?: number;
  /** Elo score from duels */
  duelScore?: number;
  duelCount?: number;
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

export interface MixVersion {
  savedAt: string;
  ingredients: MixIngredient[];
  packing?: Packing;
  rating: number;
  notes: string;
  /** What the next version changed */
  changeNote?: string;
}

export type BowlType = 'phunnel' | 'killer' | 'classic' | 'vortex';

export interface Bowl {
  id: string;
  name: string;
  grams: number;
  type?: BowlType;
}

export type LeafPreference = 'all' | 'dark' | 'blonde';

/** How a bowl is going to be packed, while it is still being filled in */
export interface BowlSetupValue {
  bowl: string;
  pack: string;
  packing?: Packing;
  gramsText: string;
}

export type RoutineAction = 'check' | 'timer' | 'gamba' | 'pack' | 'session';

/** Something that has to happen before a step can be done */
export interface RoutineWait {
  stepId: string;
  /** 'timer': only once the timer started by that step has rung */
  until: 'done' | 'timer';
}

export interface RoutineStep {
  id: string;
  label: string;
  action: RoutineAction;
  /** Timer preset for the 'timer' action */
  timerId?: string;
  waitFor?: RoutineWait[];
  /** Can't be skipped */
  required?: boolean;
}

export interface Routine {
  id: string;
  name: string;
  steps: RoutineStep[];
  updatedAt: string;
  deleted?: boolean;
}

/** A packed bowl in an in-progress routine: what is in it and how */
export interface RoutineBowl {
  pick: string;
  setup: BowlSetupValue;
}

/** Timer started by a routine step, including wall-clock end time for cross-device sync */
export interface RoutineTimerRun {
  run: string;
  first?: string;
  endsAt?: number;
  device?: string;
}

/** Where the user is in a routine. Synced across devices via RoutineState. */
export interface RoutineProgress {
  routineId: string;
  /** Ids of finished and skipped steps */
  done: string[];
  skipped: string[];
  /** Finished and skipped steps in the order it happened */
  order?: string[];
  /** 'mix:<id>' or 'tobacco:<id>' chosen by the gamba step */
  pick?: string;
  /** Bowl and packing chosen by the pack step */
  setup?: BowlSetupValue;
  /** Bowls packed before that one */
  bowls?: RoutineBowl[];
  /** The step the user chose to do next, out of order */
  focus?: string;
  /** What was started by timer steps, by step id. `first` is the timer that has to ring. */
  runs?: Record<string, RoutineTimerRun>;
  /** Timer steps whose timer has rung */
  rung?: string[];
  /** Steps the user decided not to wait for */
  forced?: string[];
  startedAt: number;
}

/** Synced snapshot of in-progress routine state (null means finished/cleared). */
export interface RoutineState {
  progress: RoutineProgress | null;
  updatedAt: string;
}

export interface SessionItem {
  tobaccoId?: string;
  brand: string;
  flavor: string;
  grams: number;
  /** Percent in the mix, so another bowl size splits exactly */
  share?: number;
  /** Grams really taken from the stash */
  deductedGrams?: number;
}

export interface SmokeSession {
  id: string;
  smokedAt: string;
  /** Name of the mix or tobacco at that time */
  title: string;
  mixId?: string;
  items: SessionItem[];
  bowl?: string;
  pack?: string;
  packing?: Packing;
  coals?: string;
  company?: string;
  rating: number; // 0 = unrated, 0.5..10
  notes: string;
  /** Name of the person who packed it, when the session came from someone else */
  packedBy?: string;
  /** The bowl is packed and waits. `smokedAt` is then when it was packed. */
  packed?: boolean;
  /** Still going on, counted from `smokedAt` */
  running?: boolean;
  /** How long it took */
  minutes?: number;
  coalSets?: number;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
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
  /** How it goes in the bowl. Ingredients are then listed from the bottom up. */
  packing?: Packing;
  pinned?: boolean;
  /** Earlier versions, oldest first */
  versions?: MixVersion[];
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
  /** Id of an earlier step in the chain to start again after this one */
  backTo?: string;
  /** Alarm sound for this step only */
  tone?: AlarmTone;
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

export interface ActiveTimer {
  id: string;
  presetName?: string;
  step: TimerStep;
  /** The whole chain, needed to go back to an earlier step. Missing on timers saved by older versions. */
  chain?: TimerStep[];
  /** Shared by all timers that came from the same start of a preset */
  runId?: string;
  /** How many times each step of the run has started, by step id. The same on all its timers. */
  rounds?: Record<string, number>;
  durationSeconds: number;
  remainingSeconds: number;
  endsAt: number | null; // epoch ms when running
  finishedAt?: number | null; // epoch ms when it reached 0
  inProgressSince?: number; // epoch ms when moved to the between-step
  status: 'running' | 'paused' | 'ringing' | 'in_progress';
  round: number;
  spawnedBranches: boolean;
  /** What "Done" replaced with this timer, so that it can be taken back (local only) */
  undo?: {
    /** The same on everything that one "Done" started */
    group: string;
    /** The confirmed timer first, then others it replaced */
    before: ActiveTimer[];
  };
}

/** Synced snapshot of active timers across devices (empty array = all done/stopped). */
export interface ActiveTimersState {
  timers: ActiveTimer[];
  updatedAt: string;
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

/** A part of the app the user can turn off */
export type Feature = 'mixes' | 'sessions' | 'timers' | 'stats' | 'prepare';

export interface AppSettings {
  stashMode: StashMode;
  lowStockGrams: number;
  authorName: string;
  alarmTone: AlarmTone;
  alarmVolume: number;
  keepScreenAwake: boolean;
  speakAlarms: boolean;
  speechLanguage: string;
  ratingScale: RatingScale;
  bowls: Bowl[];
  /** General bowl types the user doesn't want to be offered */
  hiddenBowlTypes: BowlType[];
  leafPreference: LeafPreference;
  /** Turned off on all devices. The data stays. */
  hiddenFeatures: Feature[];
  /** Turned off only on this device, never synced */
  hiddenHere: Feature[];
  lastBowlGrams: number;
  /** Timer preset started with the last session, '' for none */
  sessionTimerId: string;
  /** Routine the home screen button starts, '' to ask when there are several */
  defaultRoutineId: string;
  currency: string;
  /** Warn when a pack has been open longer than this many days, 0 = never */
  staleAfterDays: number;
  autoSyncEnabled: boolean;
  syncProvider: SyncProviderType;
  webdav?: WebDavConfig;
  gdrive?: GoogleDriveConfig;
  /** When each setting was last changed. The others are as old as `baseAt`. */
  changedAt?: Record<string, string>;
  baseAt?: string;
  updatedAt: string;
}

export interface ShishaData {
  schemaVersion: 1;
  exportedAt?: string;
  exportedBy?: string;
  tobaccos: Tobacco[];
  mixes: Mix[];
  timerPresets: TimerPreset[];
  sessions: SmokeSession[];
  routines: Routine[];
  routineState?: RoutineState;
  activeTimersState?: ActiveTimersState;
  settings: AppSettings;
  /** Only inside a sync file: photo id -> picture in base64 */
  photos?: Record<string, string>;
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
