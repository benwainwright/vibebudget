import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export const useCategoryField = () => ({ isPhone: !useIsAtLeast('sm') });
