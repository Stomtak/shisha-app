import { useMemo, useState, type ReactNode } from 'react';
import { duelRanking } from '../lib/duels';
import { computeTasteProfile, type RatedGroup, type SubRatingAverage } from '../lib/insights';
import { formatRating } from '../lib/rating';
import { formatLength } from '../lib/runningSession';
import {
  friendGap,
  mixStats,
  ratingStats,
  sessionStats,
  stashStats,
  type Count,
} from '../lib/stats';
import { useFeatures } from '../store/useFeatures';
import { useShishaStore } from '../store/useShishaStore';
import type { RatingScale, Tobacco } from '../types/shisha';
import { duelCountText } from './DuelModal';
import { RatingText } from './Rating';
import { BarList, Card, CARD, Columns, RankList, StatTile, Tiles, type BarRow } from './StatCharts';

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

const RANKED = 'Many good ratings count for more than a single one';

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const tobaccoCount = (n: number) => many(n, 'tobacco', 'tobaccos');
const nameOf = (t: Tobacco) => `${t.brand} ${t.flavor}`;
const round = (n: number) => Math.round(n).toLocaleString('en-GB');

const rated = (rows: RatedGroup[]): BarRow[] =>
  rows.map((r) => ({
    name: r.name,
    size: r.average,
    value: <RatingText rating={r.average} />,
    note: tobaccoCount(r.count),
  }));
const counted = (rows: Count[]): BarRow[] =>
  rows.map((r) => ({ name: r.name, size: r.count, value: r.count }));

/** Two columns on a wide screen, filled without gaps although the cards differ in height. */
const Pair = ({ children }: { children: ReactNode }) => (
  <div className="gap-3 md:columns-2 [&>*]:mb-3 [&>*]:break-inside-avoid">{children}</div>
);
const Empty = ({ children }: { children: ReactNode }) => (
  <p className={`${CARD} text-center text-sm text-zinc-400`}>{children}</p>
);

function RatedCard({ title, note, rows }: { title: string; note?: string; rows: RatedGroup[] }) {
  if (rows.length === 0) return null;
  return (
    <Card title={title} note={note}>
      <BarList rows={rated(rows)} max={10} />
    </Card>
  );
}

function CountCard({ title, note, rows }: { title: string; note?: string; rows: Count[] }) {
  if (rows.length === 0) return null;
  return (
    <Card title={title} note={note}>
      <BarList rows={counted(rows)} />
    </Card>
  );
}

function MonthCard({ title, months, what }: { title: string; months: Count[]; what: (n: number) => string }) {
  if (months.every((m) => m.count === 0)) return null;
  return (
    <Card title={title} note="Last 12 months">
      <Columns
        items={months.map((m) => ({
          // A single letter fits 12 columns on a phone, the full month is in the text
          label: m.name.slice(0, 1),
          count: m.count,
          text: `${m.name}: ${what(m.count)}`,
        }))}
      />
    </Card>
  );
}

function Ratings() {
  const { tobaccos, settings } = useShishaStore().data;
  const profile = useMemo(() => computeTasteProfile(tobaccos), [tobaccos]);
  const more = useMemo(() => ratingStats(tobaccos), [tobaccos]);
  const duels = useMemo(() => duelRanking(tobaccos).slice(0, 5), [tobaccos]);
  const axis = AXIS[settings.ratingScale];

  return (
    <>
      <Tiles>
        <StatTile label="Rated" value={profile.ratedCount} />
        <StatTile
          label="Average rating"
          value={profile.averageRating === null ? '-' : <RatingText rating={profile.averageRating} />}
        />
        <StatTile label="Not rated yet" value={profile.unrated.length} />
      </Tiles>
      {profile.ratedCount === 0 ? (
        <Empty>Rate a few tobaccos and this fills up.</Empty>
      ) : (
        <>
          <Card title="How you rate" note={`Number of tobaccos at each rating${axis.unit}`}>
            <Columns
              items={profile.distribution.map((count, i) => ({
                label: String(axis.label(i + 1)),
                count,
                text: `Rated ${formatRating(i + 0.5, settings.ratingScale)} to ${formatRating(i + 1, settings.ratingScale)}: ${tobaccoCount(count)}`,
              }))}
            />
          </Card>
          <Pair>
            <Card title="Your best tobaccos">
              <RankList
                rows={more.top.map((t) => ({ key: t.id, name: nameOf(t), value: <RatingText rating={t.rating} /> }))}
              />
            </Card>
            {more.bestPerTaste.length > 0 && (
              <Card title="Best one for each taste">
                <ul className="space-y-1.5">
                  {more.bestPerTaste.map(({ taste, tobacco }) => (
                    <li key={taste} className="flex items-center gap-3 text-sm">
                      <span className="w-20 shrink-0 truncate text-zinc-400">{taste}</span>
                      <span className="min-w-0 flex-1 truncate text-zinc-200">{nameOf(tobacco)}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-zinc-100">
                        <RatingText rating={tobacco.rating} />
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <RatedCard title="Your best brands" note={RANKED} rows={profile.brands} />
            <RatedCard title="Tastes you like most" note={RANKED} rows={profile.flavors} />
            <RatedCard
              title="Brands that disappoint you"
              note="Below your average, with at least two ratings"
              rows={more.worstBrands}
            />
            <RatedCard
              title="Tastes you like least"
              note="Below your average, with at least two ratings"
              rows={more.worstTastes}
            />
            <RatedCard title="Dark or blonde" note="Average rating by leaf" rows={more.leaf} />
            <RatedCard title="How strong you like it" note="Average rating by strength" rows={more.strength} />
            <RatedCard
              title="Average by category"
              rows={profile.subRatings.map((s) => ({ ...s, name: SUB_RATING_NAMES[s.key] }))}
            />
            {more.changes.length > 0 && (
              <Card title="Where you changed your mind" note="First rating and the one now">
                <ul className="space-y-1.5">
                  {more.changes.map(({ tobacco, from, to }) => (
                    <li key={tobacco.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-zinc-200">{nameOf(tobacco)}</span>
                      <span className="shrink-0 tabular-nums text-zinc-400">
                        <RatingText rating={from} /> to{' '}
                        <span className="font-semibold text-zinc-100">
                          <RatingText rating={to} />
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {duels.length > 0 && (
              <Card title="Top of your duels">
                <RankList
                  rows={duels.map((t) => ({ key: t.id, name: nameOf(t), value: duelCountText(t) }))}
                />
              </Card>
            )}
          </Pair>
        </>
      )}
    </>
  );
}

function Stash() {
  const { data } = useShishaStore();
  const s = useMemo(() => stashStats(data), [data]);
  const { currency, stashMode, staleAfterDays } = data.settings;
  const grams = stashMode === 'grams';
  return (
    <>
      <Tiles>
        <StatTile label="In your diary" value={s.total} note={many(s.brands, 'brand')} />
        <StatTile label="In stash" value={s.inStash} note={grams ? `${round(s.grams)} g` : undefined} />
        {grams && s.value > 0 && (
          <StatTile
            label="Stash is worth"
            value={`${round(s.value)} ${currency}`}
            note={s.pricedCount < s.inStash ? `${s.pricedCount} of ${s.inStash} have a price` : undefined}
          />
        )}
        {s.averageGramPrice > 0 && (
          <StatTile label="Average price of 50 g" value={`${round(s.averageGramPrice * 50)} ${currency}`} />
        )}
        <StatTile label="Want to try" value={s.wishlist} />
        <StatTile label="Would buy again" value={s.buyAgain} />
        {staleAfterDays > 0 && (
          <StatTile label="Open too long" value={s.stale} note={`More than ${many(staleAfterDays, 'day')}`} />
        )}
      </Tiles>
      <MonthCard title="Added to your diary" months={s.added} what={tobaccoCount} />
      <Pair>
        <CountCard title="Brands you have most from" note="Number of tobaccos" rows={s.biggestBrands} />
        <CountCard title="Kinds of leaf" note="Number of tobaccos" rows={s.leaf} />
      </Pair>
    </>
  );
}

function Sessions() {
  const { data } = useShishaStore();
  const mixesOn = useFeatures().mixes;
  const s = useMemo(() => sessionStats(data), [data]);
  const sessions = (n: number) => many(n, 'session');
  if (s.total === 0) return <Empty>Log your first session and this fills up.</Empty>;
  return (
    <>
      <Tiles>
        <StatTile label="Sessions" value={s.total} note={`${s.last30} in the last 30 days`} />
        <StatTile label="Tobacco smoked" value={`${round(s.grams)} g`} />
        <StatTile label="Average bowl" value={`${round(s.averageBowl)} g`} />
        {s.timedCount > 0 && (
          <>
            <StatTile
              label="Average length"
              value={formatLength(s.averageMinutes)}
              note={s.timedCount < s.total ? `From ${sessions(s.timedCount)}` : undefined}
            />
            <StatTile label="Longest session" value={formatLength(s.longestMinutes)} />
            <StatTile label="Time spent smoking" value={s.totalMinutes < 600 ? formatLength(s.totalMinutes) : `${round(s.totalMinutes / 60)} h`} />
          </>
        )}
        {s.coalSets > 0 && (
          <>
            <StatTile
              label="Sets of coals"
              value={round(s.coalSets)}
              note={s.coals > 0 ? `About ${many(s.coals, 'coal')}` : undefined}
            />
            <StatTile label="Sets in a session" value={Number(s.averageCoalSets.toFixed(1))} note="On average" />
          </>
        )}
        {s.minutesPerSet > 0 && <StatTile label="One set lasts" value={formatLength(s.minutesPerSet)} />}
        {s.averageRating > 0 && (
          <StatTile label="Average session rating" value={<RatingText rating={s.averageRating} />} />
        )}
        {s.spent > 0 && (
          <StatTile
            label="Tobacco cost"
            value={`${round(s.spent)} ${data.settings.currency}`}
            note="Only tobaccos with a price"
          />
        )}
      </Tiles>
      <Pair>
        <MonthCard title="Sessions by month" months={s.months} what={sessions} />
        <Card title="Your smoking days" note="All sessions by weekday">
          <Columns
            items={s.days.map((d) => ({
              label: d.name.slice(0, 2),
              count: d.count,
              text: `${d.name}: ${sessions(d.count)}`,
            }))}
          />
        </Card>
        {s.tobaccos.length > 0 && (
          <Card title="Smoked most" note="Number of sessions">
            <BarList
              rows={s.tobaccos.map((t) => ({
                name: t.name,
                size: t.count,
                value: t.count,
                note: `${round(t.grams)} g`,
              }))}
            />
          </Card>
        )}
        {mixesOn && <CountCard title="Mixes smoked most" note="Number of sessions" rows={s.mixes} />}
        {s.best.length > 0 && (
          <Card title="Best sessions">
            <RankList
              rows={s.best.map((x) => ({
                key: x.id,
                name: (
                  <>
                    {x.title}{' '}
                    <span className="text-xs text-zinc-400">
                      {new Date(x.smokedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </>
                ),
                value: <RatingText rating={x.rating} />,
              }))}
            />
          </Card>
        )}
        <CountCard title="Favorite bowls" note="Number of sessions" rows={s.bowls} />
        <CountCard title="How you pack" note="Number of sessions" rows={s.packs} />
        <CountCard title="Who packs for you" note="Number of sessions" rows={s.packedBy} />
        <CountCard title="Who you smoke with" note="Number of sessions" rows={s.company} />
      </Pair>
    </>
  );
}

function Mixes() {
  const { data } = useShishaStore();
  const s = useMemo(() => mixStats(data), [data]);
  if (s.total === 0) return <Empty>Save your first mix and this fills up.</Empty>;
  return (
    <>
      <Tiles>
        <StatTile label="Mixes" value={s.total} />
        <StatTile label="Ready to make" value={s.makeable} />
        {s.averageRating > 0 && (
          <StatTile label="Average rating" value={<RatingText rating={s.averageRating} />} />
        )}
        <StatTile label="Tobaccos in a mix" value={Number(s.averageSize.toFixed(1))} note="On average" />
      </Tiles>
      <Pair>
        {s.top.length > 0 && (
          <Card title="Your best mixes">
            <RankList
              rows={s.top.map((m) => ({ key: m.id, name: m.name, value: <RatingText rating={m.rating} /> }))}
            />
          </Card>
        )}
        <CountCard title="What you mix with most" note="Number of mixes" rows={s.ingredients} />
        <CountCard title="Tastes of your mixes" note="Number of mixes" rows={s.tastes} />
      </Pair>
    </>
  );
}

function Friends() {
  const { tobaccos } = useShishaStore().data;
  const friends = useMemo(
    () => computeTasteProfile(tobaccos).friends.map((f) => ({ ...f, gap: friendGap(tobaccos, f.author) })),
    [tobaccos],
  );
  if (friends.length === 0) {
    return <Empty>Import a friend&apos;s ratings in Sync &amp; Share to see how well your tastes match.</Empty>;
  }
  return (
    <Pair>
      {friends.map((f) => (
        <Card key={f.author} title={f.author} note={`${tobaccoCount(f.shared)} you both rated`}>
          <dl className="space-y-1.5 text-sm text-zinc-300">
            <div className="flex justify-between gap-3">
              <dt>Apart on average</dt>
              <dd className="font-semibold text-zinc-100">
                {f.averageDifference > 0 ? <RatingText rating={f.averageDifference} /> : 'Same ratings'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Who is stricter</dt>
              <dd className="font-semibold text-zinc-100">
                {Math.abs(f.gap) < 0.25 ? 'About the same' : f.gap > 0 ? f.author : 'You'}
              </dd>
            </div>
          </dl>
          {f.averageDifference > 0 && (
            <p className="mt-2 text-xs text-zinc-400">
              Furthest apart on {nameOf(f.biggest.tobacco)}: you <RatingText rating={f.biggest.tobacco.rating} />,
              them <RatingText rating={f.biggest.theirs} />.
            </p>
          )}
        </Card>
      ))}
    </Pair>
  );
}

const TOPICS = [
  { id: 'ratings', label: 'Ratings', View: Ratings },
  { id: 'stash', label: 'Stash', View: Stash },
  { id: 'sessions', label: 'Sessions', View: Sessions },
  { id: 'mixes', label: 'Mixes', View: Mixes },
  { id: 'friends', label: 'Friends', View: Friends },
] as const;

export function StatsView() {
  const on = useFeatures();
  const topics = TOPICS.filter((t) => (t.id !== 'sessions' && t.id !== 'mixes') || on[t.id]);
  const [chosen, setChosen] = useState<string>('ratings');
  const { id, View } = topics.find((t) => t.id === chosen) ?? topics[0];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-zinc-100">Stats</h1>
      <div role="group" aria-label="Topic" className="flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5 text-xs sm:w-fit">
        {topics.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={t.id === id}
            onClick={() => setChosen(t.id)}
            className={`min-w-0 flex-1 rounded-lg px-1.5 py-2 font-medium transition sm:px-4 ${
              t.id === id ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <View />
    </div>
  );
}
