import { useSettingsSections } from '#src/pages/settings/useSettingsSections.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useSettingsLayout() {
  const sections = useSettingsSections();
  const isNarrow = !useIsAtLeast('md');
  return { sections, isNarrow };
}
