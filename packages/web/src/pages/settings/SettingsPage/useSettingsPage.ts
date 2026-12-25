import { useSettingsSections } from '#src/pages/settings/useSettingsSections.ts';

export function useSettingsPage() {
  const sections = useSettingsSections();
  return { sections };
}
