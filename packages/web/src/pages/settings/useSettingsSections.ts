import { useMe } from '../../queries/use-queries.ts';
import { SETTINGS, USERS } from './sections.tsx';

export function useSettingsSections() {
  return useMe().data?.isAdmin ? [...SETTINGS, USERS] : SETTINGS;
}
