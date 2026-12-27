import type {
  RoutineWait, AppSettings, Mix, Routine, ShishaData, TimerPreset, Tobacco } from '../types/shisha';

const nowIso = () => new Date().toISOString();
/** Defaults and samples count as old, so on a new device they never win over synced data. */
export const UNTOUCHED = new Date(0).toISOString();

export function createDefaultSettings(): AppSettings {
  return {
    stashMode: 'checkmark',
    lowStockGrams: 25,
    authorName: '',
    alarmTone: 'classic',
    alarmVolume: 0.85,
    keepScreenAwake: true,
    speakAlarms: false,
    speechLanguage: 'en-US',
    ratingScale: 'ten',
    bowls: [],
    hiddenBowlTypes: [],
    leafPreference: 'all',
    hiddenFeatures: [],
    hiddenHere: [],
    lastBowlGrams: 18,
    sessionTimerId: '',
    defaultRoutineId: '',
    currency: 'Kč',
    staleAfterDays: 90,
    autoSyncEnabled: false,
    syncProvider: 'none',
    webdav: {
      url: '',
      username: '',
      password: '',
      filePath: '/ShishaApp/shisha-diary.json',
    },
    gdrive: {
      clientId: '',
      fileName: 'shisha-diary.json',
    },
    updatedAt: UNTOUCHED,
  };
}

export function createDefaultTimerPresets(): TimerPreset[] {
  return [
    {
      id: 'preset-full-session-chain',
      name: 'Full Session (Heat -> Bowl/Ash + New Coals)',
      steps: [
        {
          id: 'step-heat-17',
          label: 'Coal Heat-up',
          durationSeconds: 17 * 60,
          loop: false,
          nextSteps: [
            {
              id: 'step-bowl-7',
              label: 'Bowl Heat-up',
              durationSeconds: 7 * 60,
              loop: false,
              nextSteps: [
                {
                  id: 'step-ash-15',
                  label: 'Ash Coals',
                  durationSeconds: 15 * 60,
                  loop: true,
                },
              ],
            },
            {
              id: 'step-more-coals-75',
              label: 'Prepare More Coals',
              durationSeconds: 75 * 60,
              loop: false,
            },
          ],
        },
      ],
      updatedAt: UNTOUCHED,
    },
    {
      id: 'preset-endless-coals',
      name: 'Endless Coals (prepare, heat, repeat)',
      steps: [
        {
          id: 'step-prepare-coals-60',
          label: 'Prepare more coals',
          durationSeconds: 60 * 60,
          loop: false,
          nextSteps: [
            {
              id: 'step-heat-new-coals-15',
              label: 'Heat the new coals',
              durationSeconds: 15 * 60,
              loop: false,
              backTo: 'step-prepare-coals-60',
            },
          ],
        },
      ],
      updatedAt: UNTOUCHED,
    },
    {
      id: 'preset-ashing-15',
      name: 'Ash & Flip Coals (15m loop)',
      steps: [{ id: 'step-ash-15-solo', label: 'Ash & Flip Coals', durationSeconds: 15 * 60, loop: true }],
      updatedAt: UNTOUCHED,
    },
    {
      id: 'preset-heatup-coals',
      name: 'Coal Burner Heat-up (17m)',
      steps: [{ id: 'step-heat-solo', label: 'Coal Burner Heat-up', durationSeconds: 17 * 60, loop: false }],
      updatedAt: UNTOUCHED,
    },
    {
      id: 'preset-ashing-12',
      name: 'Ash & Flip Coals (12m loop)',
      steps: [{ id: 'step-ash-12', label: 'Ash & Flip Coals', durationSeconds: 12 * 60, loop: true }],
      updatedAt: UNTOUCHED,
    },
  ];
}

export function createSampleTobaccos(): Tobacco[] {
  const ts = nowIso();
  return [
    {
      id: 'tob-musthave-pinkman',
      brand: 'MustHave',
      flavor: 'Pinkman',
      leafType: 'dark',
      rating: 9.0,
      strength: 3,
      heatResistance: 4,
      tags: ['berry', 'grapefruit', 'sweet', 'fruity'],
      notes: 'Sweet pink grapefruit, raspberry, and strawberry. Great standalone or as a fruity base.',
      inStash: true,
      grams: 95,
      createdAt: ts,
      updatedAt: UNTOUCHED,
    },
    {
      id: 'tob-darkside-supernova',
      brand: 'Darkside',
      flavor: 'Supernova',
      line: 'Core',
      leafType: 'dark',
      rating: 8.5,
      strength: 3,
      heatResistance: 5,
      tags: ['icy', 'cooling', 'mixer'],
      notes: 'Pure cold menthol kick without sweet mint taste. Use 5-15% in mixes.',
      inStash: true,
      grams: 45,
      createdAt: ts,
      updatedAt: UNTOUCHED,
    },
    {
      id: 'tob-element-citrus',
      brand: 'Element',
      flavor: 'Pomelo',
      line: 'Water',
      leafType: 'dark',
      rating: 8.0,
      strength: 3,
      heatResistance: 4,
      tags: ['citrus', 'sour', 'fresh'],
      notes: 'Crisp bitter-sweet pomelo citrus, cuts through heavy sweet berries.',
      inStash: true,
      grams: 60,
      createdAt: ts,
      updatedAt: UNTOUCHED,
    },
    {
      id: 'tob-tangiers-canemint',
      brand: 'Tangiers',
      flavor: 'Cane Mint',
      line: 'Noir',
      leafType: 'dark',
      rating: 9.5,
      strength: 5,
      heatResistance: 3,
      tags: ['mint', 'peppermint', 'classic'],
      notes: 'Dense pack on phunnel. Intense sweet peppermint with heavy buzz.',
      inStash: false,
      grams: 0,
      createdAt: ts,
      updatedAt: UNTOUCHED,
    },
  ];
}

export function createSampleMixes(): Mix[] {
  const ts = nowIso();
  return [
    {
      id: 'mix-icy-pink-citrus',
      name: 'Icy Pink Citrus',
      ingredients: [
        {
          tobaccoId: 'tob-musthave-pinkman',
          brand: 'MustHave',
          flavor: 'Pinkman',
          percentage: 60,
        },
        {
          tobaccoId: 'tob-element-citrus',
          brand: 'Element',
          flavor: 'Pomelo',
          percentage: 30,
        },
        {
          tobaccoId: 'tob-darkside-supernova',
          brand: 'Darkside',
          flavor: 'Supernova',
          percentage: 10,
        },
      ],
      rating: 9.0,
      tags: ['fruity', 'citrus', 'icy', 'fresh'],
      notes: 'Bright berry-citrus daily smoke with a clean cold finish.',
      bowl: 'Phunnel',
      pack: 'Fluff',
      coals: '3x 26mm',
      createdAt: ts,
      updatedAt: UNTOUCHED,
    },
  ];
}

const after = (stepId: string, until: RoutineWait['until'] = 'done'): RoutineWait => ({ stepId, until });

export function createDefaultRoutines(): Routine[] {
  return [
    {
      id: 'routine-default',
      name: 'Prepare a hookah',
      steps: [
        { id: 'routine-water', label: 'Rinse the base and fill it with fresh water', action: 'check' },
        { id: 'routine-coals', label: 'Put the coals on the burner', action: 'timer', timerId: 'preset-heatup-coals' },
        { id: 'routine-pick', label: 'Pick what to smoke', action: 'gamba' },
        { id: 'routine-pack', label: 'Pack the bowl', action: 'pack' },
        { id: 'routine-cover', label: 'Put on the foil or HMD', action: 'check', waitFor: [after('routine-pack')] },
        { id: 'routine-air', label: 'Put it together and check the airflow', action: 'check', waitFor: [after('routine-water'), after('routine-cover')] },
        { id: 'routine-heat', label: 'Put the coals on and start ashing', action: 'timer', timerId: 'preset-ashing-15', waitFor: [after('routine-air'), after('routine-coals', 'timer')] },
        { id: 'routine-log', label: 'Start the session', action: 'session', waitFor: [after('routine-heat')] },
      ],
      updatedAt: UNTOUCHED,
    },
  ];
}

export function createInitialData(includeSamples = true): ShishaData {
  return {
    schemaVersion: 1,
    tobaccos: includeSamples ? createSampleTobaccos() : [],
    mixes: includeSamples ? createSampleMixes() : [],
    timerPresets: createDefaultTimerPresets(),
    sessions: [],
    routines: createDefaultRoutines(),
    settings: createDefaultSettings(),
  };
}
