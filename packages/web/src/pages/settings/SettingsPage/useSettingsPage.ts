import { USERS } from '#src/pages/settings/sections.tsx';
import { useSettingsSections } from '#src/pages/settings/useSettingsSections.ts';

export function useSettingsPage() {
  const sections = useSettingsSections();
  return { own: sections.filter((section) => section !== USERS), forAdmins: sections.filter((section) => section === USERS) };
}
