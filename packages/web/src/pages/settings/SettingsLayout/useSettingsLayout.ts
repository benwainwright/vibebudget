import { useSettingsGroups } from '#src/pages/settings/useSettingsGroups.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export const useSettingsLayout = () => ({
  groups: useSettingsGroups(),
  isNarrow: !useIsAtLeast('lg'),
});
