import { useSettingsSections } from '../useSettingsSections.ts';

export function useSettingsPage() {
  const sections = useSettingsSections();
  return { sections };
}
