import type { AppSettings, Mix, ShishaData, TimerPreset, Tobacco } from '../types/shisha';

const nowIso = () => new Date().toISOString();

export function createDefaultSettings(): AppSettings {
  return {
    stashMode: 'checkmark',
    lowStockGrams: 25,
    authorName: '',
    alarmTone: 'classic',
    alarmVolume: 0.85,
    keepScreenAwake: true,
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
    updatedAt: nowIso(),
  };
}

export function createDefaultTimerPresets(): TimerPreset[] {
  const ts = nowIso();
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
      updatedAt: ts,
    },
    {
      id: 'preset-ashing-15',
      name: 'Ash & Flip Coals (15m loop)',
      steps: [{ id: 'step-ash-15-solo', label: 'Ash & Flip Coals', durationSeconds: 15 * 60, loop: true }],
      updatedAt: ts,
    },
    {
      id: 'preset-heatup-coals',
      name: 'Coal Burner Heat-up (17m)',
      steps: [{ id: 'step-heat-solo', label: 'Coal Burner Heat-up', durationSeconds: 17 * 60, loop: false }],
      updatedAt: ts,
    },
    {
      id: 'preset-ashing-12',
      name: 'Ash & Flip Coals (12m loop)',
      steps: [{ id: 'step-ash-12', label: 'Ash & Flip Coals', durationSeconds: 12 * 60, loop: true }],
      updatedAt: ts,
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
      updatedAt: ts,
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
      updatedAt: ts,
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
      updatedAt: ts,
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
      updatedAt: ts,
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
      updatedAt: ts,
    },
  ];
}

export function createInitialData(includeSamples = true): ShishaData {
  return {
    schemaVersion: 1,
    tobaccos: includeSamples ? createSampleTobaccos() : [],
    mixes: includeSamples ? createSampleMixes() : [],
    timerPresets: createDefaultTimerPresets(),
    settings: createDefaultSettings(),
  };
}
