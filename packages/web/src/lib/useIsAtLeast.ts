import { valueFor } from '@budget/core';
import { useIsMedia } from './useIsMedia.ts';

const WIDTHS = { sm: 36, md: 48, lg: 62, xl: 75, laptop: 87.5, xxl: 100 };

export const useIsAtLeast = (size: keyof typeof WIDTHS): boolean =>
  useIsMedia(`(min-width: ${String(valueFor(WIDTHS, size))}em)`);
