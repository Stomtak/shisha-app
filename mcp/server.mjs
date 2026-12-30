#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const WEBDAV_URL = process.env.SHISHA_WEBDAV_URL?.trim() || '';
const WEBDAV_USER = process.env.SHISHA_WEBDAV_USERNAME || '';
const WEBDAV_PASS = process.env.SHISHA_WEBDAV_PASSWORD || '';
const WEBDAV_PATH = process.env.SHISHA_WEBDAV_PATH?.trim() || '/ShishaApp/shisha-diary.json';
const DATA_FILE = resolve(process.env.SHISHA_DATA_FILE || './shisha-diary.json');

/** "Bnpapa" on the pack is "Bananapapa": one key for both names. */
const ALIASES = new Map(
  Object.entries(
    JSON.parse(readFileSync(new URL('../src/data/aliases.json', import.meta.url), 'utf8')),
  ).flatMap(([brand, pairs]) =>
    Object.entries(pairs).map(([pack, original]) => [
      `${nameKey(brand)}::${nameKey(pack)}`,
      nameKey(original),
    ]),
  ),
);

function nameKey(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function flavorKey(brand, flavor) {
  const id = `${nameKey(brand)}::${nameKey(flavor)}`;
  return ALIASES.has(id) ? `${nameKey(brand)}::${ALIASES.get(id)}` : id;
}

function emptyData() {
  // Old on purpose, so these defaults never win over the user's own settings
  const now = new Date(0).toISOString();
  return {
    schemaVersion: 1,
    tobaccos: [],
    mixes: [],
    timerPresets: [],
    settings: {
      stashMode: 'checkmark',
      lowStockGrams: 25,
      authorName: '',
      alarmTone: 'classic',
      alarmVolume: 0.85,
      keepScreenAwake: true,
      autoSyncEnabled: false,
      syncProvider: 'none',
      updatedAt: now,
    },
  };
}

const WEBDAV_TIMEOUT_MS = 15_000;
let lastWebdavEtag = null;

function assertSafeWebdavUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error('SHISHA_WEBDAV_URL must use https:// (http:// is allowed only for localhost).');
  }
  return parsed;
}

function webdavTargetUrl() {
  assertSafeWebdavUrl(WEBDAV_URL);
  const base = WEBDAV_URL.replace(/\/+$/, '');
  const path = WEBDAV_PATH.startsWith('/') ? WEBDAV_PATH : `/${WEBDAV_PATH}`;
  return `${base}${path}`;
}

function webdavHeaders() {
  const headers = {};
  if (WEBDAV_USER || WEBDAV_PASS) {
    headers.Authorization = `Basic ${Buffer.from(`${WEBDAV_USER}:${WEBDAV_PASS}`).toString('base64')}`;
  }
  return headers;
}

async function loadData() {
  if (WEBDAV_URL) {
    const res = await fetch(webdavTargetUrl(), {
      headers: webdavHeaders(),
      signal: AbortSignal.timeout(WEBDAV_TIMEOUT_MS),
    });
    if (res.status === 404) {
      lastWebdavEtag = null;
      return emptyData();
    }
    if (!res.ok) throw new Error(`WebDAV GET failed (${res.status} ${res.statusText})`);
    lastWebdavEtag = res.headers.get('etag');
    const parsed = await res.json();
    return { ...emptyData(), ...parsed };
  }

  try {
    const raw = await readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...emptyData(), ...parsed };
  } catch (err) {
    if (err && err.code === 'ENOENT') return emptyData();
    throw err;
  }
}

async function saveData(data) {
  const payload = JSON.stringify(
    { ...data, exportedAt: new Date().toISOString() },
    null,
    2,
  );

  if (WEBDAV_URL) {
    const headers = {
      ...webdavHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
    };
    if (lastWebdavEtag) headers['If-Match'] = lastWebdavEtag;
    const res = await fetch(webdavTargetUrl(), {
      method: 'PUT',
      headers,
      body: payload,
      signal: AbortSignal.timeout(WEBDAV_TIMEOUT_MS),
    });
    if (res.status === 412) {
      throw new Error('WebDAV PUT rejected (412 Precondition Failed): remote file changed concurrently; reload and retry.');
    }
    if (!res.ok) throw new Error(`WebDAV PUT failed (${res.status} ${res.statusText})`);
    lastWebdavEtag = res.headers.get('etag') || lastWebdavEtag;
    return;
  }

  await mkdir(dirname(DATA_FILE), { recursive: true });
  await writeFile(DATA_FILE, payload, 'utf8');
}

function isInStash(tobacco, stashMode) {
  if (tobacco.deleted) return false;
  return stashMode === 'grams' ? Number(tobacco.grams || 0) > 0 : Boolean(tobacco.inStash);
}

function isMixMakeable(mix, tobaccos, stashMode) {
  if (!Array.isArray(mix.ingredients) || mix.ingredients.length === 0) return false;
  return mix.ingredients.every((ing) => {
    const match = tobaccos.find(
      (t) =>
        !t.deleted &&
        ((ing.tobaccoId && t.id === ing.tobaccoId) ||
          flavorKey(t.brand, t.flavor) === flavorKey(ing.brand, ing.flavor)),
    );
    return Boolean(match && isInStash(match, stashMode));
  });
}

const server = new McpServer({
  name: 'shisha-diary',
  version: '0.1.0',
});

server.tool(
  'list_available_tobaccos',
  'List all tobaccos currently in the user stash so you can craft a shisha mix from what they actually have.',
  {
    tag: z.string().optional().describe('Optional flavor tag filter (e.g. berry, citrus, icy)'),
    brand: z.string().optional().describe('Optional brand filter'),
    minRating: z.number().min(0).max(10).optional().describe('Optional minimum personal rating'),
  },
  async ({ tag, brand, minRating }) => {
    const data = await loadData();
    const mode = data.settings?.stashMode || 'checkmark';
    let list = data.tobaccos.filter((t) => isInStash(t, mode));

    if (tag) {
      const q = tag.toLowerCase();
      list = list.filter((t) => (t.tags || []).some((x) => x.toLowerCase().includes(q)));
    }
    if (brand) {
      const q = brand.toLowerCase();
      list = list.filter((t) => t.brand.toLowerCase().includes(q));
    }
    if (typeof minRating === 'number') {
      list = list.filter((t) => (t.rating || 0) >= minRating);
    }

    list.sort((a, b) => (b.rating || 0) - (a.rating || 0));

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              stashMode: mode,
              count: list.length,
              tobaccos: list.map((t) => ({
                id: t.id,
                brand: t.brand,
                flavor: t.flavor,
                line: t.line,
                leafType: t.leafType,
                rating: t.rating,
                strength: t.strength,
                heatResistance: t.heatResistance,
                tags: t.tags,
                notes: t.notes,
                inStash: t.inStash,
                grams: t.grams,
              })),
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  'list_all_tobaccos',
  'List all tobaccos in the diary (both in-stash and out-of-stock).',
  {
    query: z.string().optional().describe('Optional search query across brand, flavor, tags, notes'),
  },
  async ({ query }) => {
    const data = await loadData();
    const q = query?.trim().toLowerCase();
    const list = data.tobaccos
      .filter((t) => !t.deleted)
      .filter((t) => {
        if (!q) return true;
        return (
          t.brand.toLowerCase().includes(q) ||
          t.flavor.toLowerCase().includes(q) ||
          (t.notes || '').toLowerCase().includes(q) ||
          (t.tags || []).some((tag) => tag.toLowerCase().includes(q))
        );
      });

    return {
      content: [{ type: 'text', text: JSON.stringify({ count: list.length, tobaccos: list }, null, 2) }],
    };
  },
);

server.tool(
  'list_mixes',
  'List saved hookah mix recipes, optionally filtered to mixes makeable right now from available stash.',
  {
    makeableOnly: z.boolean().optional().describe('If true, return only mixes where all ingredients are in stash'),
  },
  async ({ makeableOnly }) => {
    const data = await loadData();
    const mode = data.settings?.stashMode || 'checkmark';
    let list = data.mixes.filter((m) => !m.deleted);
    if (makeableOnly) {
      list = list.filter((m) => isMixMakeable(m, data.tobaccos, mode));
    }
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              count: list.length,
              mixes: list.map((m) => ({
                ...m,
                makeableNow: isMixMakeable(m, data.tobaccos, mode),
              })),
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  'get_stash_summary',
  'Get a summary of available tobaccos grouped by flavor tags and brands for mix brainstorming.',
  {},
  async () => {
    const data = await loadData();
    const mode = data.settings?.stashMode || 'checkmark';
    const available = data.tobaccos.filter((t) => isInStash(t, mode));
    const tags = Object.create(null);
    const brands = Object.create(null);
    for (const t of available) {
      brands[t.brand] = (brands[t.brand] || 0) + 1;
      for (const tag of t.tags || []) {
        tags[tag] = (tags[tag] || 0) + 1;
      }
    }
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              source: WEBDAV_URL ? `webdav:${WEBDAV_PATH}` : DATA_FILE,
              stashMode: mode,
              availableCount: available.length,
              totalTobaccos: data.tobaccos.filter((t) => !t.deleted).length,
              totalMixes: data.mixes.filter((m) => !m.deleted).length,
              brands,
              tags,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  'save_mix',
  'Save a newly created shisha mix recipe into the user diary.',
  {
    name: z.string().min(1),
    ingredients: z
      .array(
        z.object({
          tobaccoId: z.string().optional(),
          brand: z.string().min(1),
          flavor: z.string().min(1),
          percentage: z.number().min(1).max(100),
        }),
      )
      .min(1),
    rating: z.number().min(0).max(10).default(0),
    tags: z.array(z.string()).default([]),
    notes: z.string().default(''),
    bowl: z.string().optional(),
    pack: z.string().optional(),
    coals: z.string().optional(),
  },
  async ({ name, ingredients, rating, tags, notes, bowl, pack, coals }) => {
    const data = await loadData();
    const now = new Date().toISOString();

    const linkedIngredients = ingredients.map((ing) => {
      if (ing.tobaccoId) return ing;
      const match = data.tobaccos.find(
        (t) =>
          !t.deleted &&
          t.brand.toLowerCase() === ing.brand.toLowerCase() &&
          t.flavor.toLowerCase() === ing.flavor.toLowerCase(),
      );
      return match ? { ...ing, tobaccoId: match.id } : ing;
    });

    const created = {
      id: randomUUID(),
      name,
      ingredients: linkedIngredients,
      rating,
      tags,
      notes,
      bowl,
      pack,
      coals,
      createdBy: 'AI / MCP',
      createdAt: now,
      updatedAt: now,
    };

    data.mixes = [created, ...data.mixes];
    await saveData(data);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ saved: true, mix: created }, null, 2),
        },
      ],
    };
  },
);

server.tool(
  'update_stash',
  'Update whether a tobacco is in stash or set its remaining grams.',
  {
    tobaccoId: z.string().min(1),
    inStash: z.boolean().optional(),
    grams: z.number().min(0).optional(),
  },
  async ({ tobaccoId, inStash, grams }) => {
    const data = await loadData();
    const idx = data.tobaccos.findIndex((t) => !t.deleted && t.id === tobaccoId);
    if (idx === -1) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Tobacco not found: ${tobaccoId}` }],
      };
    }

    const current = data.tobaccos[idx];
    const nextGrams =
      typeof grams === 'number'
        ? Math.round(grams)
        : typeof inStash === 'boolean'
          ? inStash
            ? Math.max(current.grams || 0, 50)
            : 0
          : current.grams;
    const nextInStash =
      typeof inStash === 'boolean' ? inStash : nextGrams > 0;

    data.tobaccos[idx] = {
      ...current,
      inStash: nextInStash,
      grams: nextGrams,
      ...(nextInStash ? { wishlist: false } : {}),
      updatedAt: new Date().toISOString(),
    };
    await saveData(data);

    return {
      content: [{ type: 'text', text: JSON.stringify({ updated: data.tobaccos[idx] }, null, 2) }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('shisha-diary MCP server error:', err);
  process.exit(1);
});
