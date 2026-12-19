import type { Mix, MixIngredient, StashMode, Tobacco } from '../types/shisha';

export function isTobaccoInStash(tobacco: Tobacco, mode: StashMode): boolean {
  if (tobacco.deleted) return false;
  return mode === 'grams' ? tobacco.grams > 0 : tobacco.inStash;
}

export function isTobaccoLowStock(
  tobacco: Tobacco,
  mode: StashMode,
  lowStockGrams: number,
): boolean {
  if (mode !== 'grams') return false;
  return tobacco.grams > 0 && tobacco.grams <= lowStockGrams;
}

export function findMatchingTobacco(
  ingredient: MixIngredient,
  tobaccos: Tobacco[],
): Tobacco | undefined {
  if (ingredient.tobaccoId) {
    const byId = tobaccos.find((t) => !t.deleted && t.id === ingredient.tobaccoId);
    if (byId) return byId;
  }
  const b = ingredient.brand.trim().toLowerCase();
  const f = ingredient.flavor.trim().toLowerCase();
  return tobaccos.find(
    (t) =>
      !t.deleted &&
      t.brand.trim().toLowerCase() === b &&
      t.flavor.trim().toLowerCase() === f,
  );
}

export interface MixAvailability {
  makeable: boolean;
  availableCount: number;
  totalCount: number;
  missingIngredients: MixIngredient[];
}

export function checkMixAvailability(
  mix: Mix,
  tobaccos: Tobacco[],
  mode: StashMode,
): MixAvailability {
  const missing: MixIngredient[] = [];
  let availableCount = 0;

  for (const ing of mix.ingredients) {
    const match = findMatchingTobacco(ing, tobaccos);
    if (match && isTobaccoInStash(match, mode)) {
      availableCount += 1;
    } else {
      missing.push(ing);
    }
  }

  return {
    makeable: mix.ingredients.length > 0 && missing.length === 0,
    availableCount,
    totalCount: mix.ingredients.length,
    missingIngredients: missing,
  };
}
