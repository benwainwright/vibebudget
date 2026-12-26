import { SETTINGS_GROUPS } from '#src/pages/settings/sections.tsx';
import { useSettingsSections } from '#src/pages/settings/useSettingsSections.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useSettingsLayout() {
  const sections = useSettingsSections();
  const groups = SETTINGS_GROUPS.map((name) => ({ name, sections: sections.filter(({ group }) => group === name) }));
  return { groups, isNarrow: !useIsAtLeast('lg') };
}
