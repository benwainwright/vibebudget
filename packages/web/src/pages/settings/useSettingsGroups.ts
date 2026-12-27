import { useMe } from '#src/queries/use-queries.ts';
import { SETTINGS, SETTINGS_GROUPS, USERS } from './sections.tsx';

export function useSettingsGroups() {
  const sections = useMe().data?.isAdmin === true ? [...SETTINGS, USERS] : SETTINGS;
  return SETTINGS_GROUPS.map((name) => ({
    name,
    sections: sections.filter(({ group }) => group === name),
  }));
}
