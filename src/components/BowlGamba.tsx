import { bowlTypeFor, BOWL_TYPES, type BowlOption } from '../lib/bowls';
import { useShishaStore } from '../store/useShishaStore';
import { BowlDrawing } from './BowlDrawing';
import { Gamba, TIERS, type GambaItem } from './Gamba';

/** Only for the look of the reel: every bowl has the same chance. */
const COLORS = [TIERS.legendary, TIERS.epic, TIERS.rare, TIERS.common];

export function BowlGamba({
  options,
  onPick,
  onClose,
}: {
  options: BowlOption[];
  onPick: (bowl: BowlOption) => void;
  onClose: () => void;
}) {
  const bowls = useShishaStore().data.settings.bowls ?? [];
  const items = options.map((bowl, i): GambaItem => {
    const type = BOWL_TYPES.find((t) => t.id === bowlTypeFor(bowl.name, bowls))?.label;
    return {
      id: String(i),
      top: type && type !== bowl.name ? type : 'Bowl',
      name: bowl.name,
      bottom: bowl.grams ? `${bowl.grams}g` : '',
      tier: { ...COLORS[i % COLORS.length], label: 'Your bowl' },
      weight: 1,
    };
  });
  return (
    <Gamba
      title="Which bowl?"
      items={items}
      hint="Every bowl has the same chance."
      empty="Add a bowl first."
      details={(item) => (
        <div className="mt-3 flex justify-center">
          <BowlDrawing shares={[{ name: 'Tobacco', percentage: 100 }]} packing="mixed" bowl={item.name} />
        </div>
      )}
      takeLabel="Use this bowl"
      onTake={(item) => onPick(options[Number(item.id)])}
      onClose={onClose}
    />
  );
}
