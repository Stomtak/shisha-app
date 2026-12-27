import { useMemo, useState, type ReactNode } from 'react';
import { Star, Swords, Zap, Search } from 'lucide-react';
import { duelRanking } from '../lib/duels';
import { computeTasteProfile, type RatedGroup, type SubRatingAverage } from '../lib/insights';
import { formatRating } from '../lib/rating';
import { useShishaStore } from '../store/useShishaStore';
import type { RatingScale, Tobacco } from '../types/shisha';
import { DuelModal, duelCountText, type DuelTab } from './DuelModal';
import { QuickRateModal } from './QuickRateModal';
import { TasteFinder } from './TasteFinder';
import { RatingText } from './Rating';
import { TobaccoModal } from './TobaccoModal';

const CARD = 'rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4';

const HEADER_BUTTON =
  'inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800';
const TOP_DUELS = 5;

const SUB_RATING_NAMES: Record<SubRatingAverage['key'], string> = {
  taste: 'Taste',
  smoke: 'Smoke',
  longevity: 'Longevity',
  aroma: 'Aroma',
};

/** Label under a chart column that holds ratings up to `rating` */
const AXIS: Record<RatingScale, { unit: string; label: (rating: number) => number }> = {
  ten: { unit: '', label: (r) => r },
  stars: { unit: ', in stars', label: (r) => r / 2 },
  percent: { unit: ', in percent', label: (r) => r * 10 },
};

const tobaccoCount = (n: number) => `${n} ${n === 1 ? 'tobacco' : 'tobaccos'}`;

function StatTile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className={CARD}>
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-zinc-100">{value}</div>
    </div>
  );
}

function RatingChart({ distribution }: { distribution: number[] }) {
  const { ratingScale } = useShishaStore().data.settings;
  const axis = AXIS[ratingScale];
  const max = Math.max(1, ...distribution);
  return (
    <section className={CARD}>
      <h2 className="text-sm font-semibold text-zinc-100">How you rate</h2>
      <p className="text-xs text-zinc-400">Number of tobaccos at each rating{axis.unit}</p>
      <ol className="mt-3 flex">
        {distribution.map((count, i) => {
          const from = formatRating(i + 0.5, ratingScale);
          const to = formatRating(i + 1, ratingScale);
          const text = `Rated ${from} to ${to}: ${tobaccoCount(count)}`;
          return (
            <li key={i} tabIndex={0} aria-label={text} className="group relative flex-1 outline-none">
              <div className="flex h-32 flex-col items-center justify-end border-b border-zinc-700 group-hover:bg-zinc-800/40 group-focus-visible:bg-zinc-800/40">
                {count > 0 && <span className="mb-1 text-xs text-zinc-300">{count}</span>}
                <div
                  className="w-3/5 max-w-6 rounded-t bg-rose-500"
                  style={{ height: `${(count / max) * 80}%` }}
                />
              </div>
              <div className="mt-1.5 text-center text-xs tabular-nums text-zinc-400">
                {axis.label(i + 1)}
              </div>
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -top-1 z-10 hidden whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 shadow-lg group-hover:block group-focus-visible:block ${
                  i < 5 ? 'left-0' : 'right-0'
                }`}
              >
                {text}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function GroupList({ title, rows, empty }: { title: string; rows: RatedGroup[]; empty: string }) {
  return (
    <section className={CARD}>
      <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-400">{empty}</p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {rows.map((row) => (
            <li key={row.name} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-zinc-200">{row.name}</span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="text-xs text-zinc-400">{tobaccoCount(row.count)}</span>
                <span className="w-12 text-right font-semibold tabular-nums text-zinc-100">
                  <RatingText rating={row.average} />
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function RatingsView() {
  const { data, upsertTobacco } = useShishaStore();
  const [rating, setRating] = useState<Tobacco | null>(null);
  const [quickRating, setQuickRating] = useState(false);
  const [duels, setDuels] = useState<DuelTab | null>(null);
  const [finding, setFinding] = useState(false);
  const profile = useMemo(() => computeTasteProfile(data.tobaccos), [data.tobaccos]);
  const topDuels = useMemo(() => duelRanking(data.tobaccos).slice(0, TOP_DUELS), [data.tobaccos]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">My Taste</h1>
          <p className="text-xs text-zinc-400">What your ratings say about you</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setFinding(true)} className={HEADER_BUTTON}>
            <Search className="h-3.5 w-3.5" /> Find by taste
          </button>
          <button type="button" onClick={() => setDuels('duel')} className={HEADER_BUTTON}>
            <Swords className="h-3.5 w-3.5" /> Duels
          </button>
          <button type="button" onClick={() => setQuickRating(true)} className={HEADER_BUTTON}>
            <Zap className="h-3.5 w-3.5" /> Quick rating
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <StatTile label="Rated" value={String(profile.ratedCount)} />
        <StatTile
          label="Average rating"
          value={<RatingText rating={profile.averageRating ?? 0} />}
        />
        <StatTile label="Not rated yet" value={String(profile.unrated.length)} />
      </div>

      {profile.unrated.length > 0 && (
        <section className={CARD}>
          <h2 className="text-sm font-semibold text-zinc-100">Waiting for your rating</h2>
          <ul className="mt-1 divide-y divide-zinc-800">
            {profile.unrated.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate text-zinc-200">
                  <span className="text-zinc-400">{t.brand}</span> {t.flavor}
                </span>
                <button
                  type="button"
                  onClick={() => setRating(t)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
                >
                  <Star className="h-3.5 w-3.5" /> Rate
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {profile.ratedCount > 0 && (
        <>
          <RatingChart distribution={profile.distribution} />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <GroupList title="Your best brands" rows={profile.brands} empty="" />
            <GroupList
              title="Flavors you like most"
              rows={profile.flavors}
              empty="Add tags like berry or mint to your tobaccos to see this."
            />
            {topDuels.length > 0 && (
              <section className={CARD}>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-zinc-100">Top of your duels</h2>
                  <button
                    type="button"
                    onClick={() => setDuels('ranking')}
                    className="-my-1 rounded-lg px-2 py-1.5 text-xs font-medium text-rose-400 hover:bg-zinc-800"
                  >
                    Full ranking
                  </button>
                </div>
                <ol className="mt-2 space-y-1.5">
                  {topDuels.map((t, i) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-zinc-200">
                        <span className="tabular-nums text-zinc-400">{i + 1}.</span> {t.brand} {t.flavor}
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="text-xs text-zinc-400">{duelCountText(t)}</span>
                        <span className="w-12 text-right font-semibold tabular-nums text-zinc-100">
                          <RatingText rating={t.rating} />
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {profile.subRatings.length > 0 && (
              <GroupList
                title="Average by category"
                rows={profile.subRatings.map((s) => ({ ...s, name: SUB_RATING_NAMES[s.key] }))}
                empty=""
              />
            )}
          </div>
          <section className={CARD}>
            <h2 className="text-sm font-semibold text-zinc-100">You and your friends</h2>
            {profile.friends.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-400">
                Import a friend&apos;s ratings in Sync &amp; Share to see how well your tastes match.
              </p>
            ) : (
              <ul className="mt-2 space-y-3">
                {profile.friends.map((f) => (
                  <li key={f.author} className="text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate font-medium text-zinc-200">{f.author}</span>
                      <span className="shrink-0 text-zinc-300">
                        {f.averageDifference > 0 ? (
                          <>
                            <RatingText rating={f.averageDifference} /> apart on average
                          </>
                        ) : (
                          'Same ratings'
                        )}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {tobaccoCount(f.shared)} in common. Furthest apart on {f.biggest.tobacco.brand}{' '}
                      {f.biggest.tobacco.flavor}: you{' '}
                      <RatingText rating={f.biggest.tobacco.rating} />, them{' '}
                      <RatingText rating={f.biggest.theirs} />.
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {duels && <DuelModal initialTab={duels} onClose={() => setDuels(null)} />}
      {finding && <TasteFinder onClose={() => setFinding(false)} />}
      {quickRating && <QuickRateModal onClose={() => setQuickRating(false)} />}

      {rating && (
        <TobaccoModal
          initial={rating}
          stashMode={data.settings.stashMode}
          onSave={upsertTobacco}
          onClose={() => setRating(null)}
        />
      )}
    </div>
  );
}
