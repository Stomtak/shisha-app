import { featuresOf, type Features } from '../lib/features';
import { useShishaStore } from './useShishaStore';

/** Which parts of the app the user wants to see. */
export const useFeatures = (): Features => featuresOf(useShishaStore().data.settings);
