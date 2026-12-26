import { useSyncExternalStore } from 'react';
import { keptChanges } from './kept-changes.ts';

export const useKeptChanges = () => useSyncExternalStore(keptChanges.subscribe, keptChanges.all);
