import { USERS } from '#src/pages/settings/sections.tsx';
import { useSettingsSections } from '#src/pages/settings/useSettingsSections.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useSettingsLayout() {
  const sections = useSettingsSections();
  const isNarrow = !useIsAtLeast('md');
  const reserved = sections.includes(USERS) ? null : USERS.label;
  return { sections, isNarrow, reserved };
}
