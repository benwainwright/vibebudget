import { useMe } from '#src/queries/use-queries.ts';
import { SETTINGS, USERS } from './sections.tsx';

export function useSettingsSections() {
  return useMe().data?.isAdmin === true ? [...SETTINGS, USERS] : SETTINGS;
}
