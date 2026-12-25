import { useSettingsSections } from '#src/pages/settings/useSettingsSections.ts';
import { Grid } from 'antd';

export function useSettingsLayout() {
  const sections = useSettingsSections();
  const isNarrow = Grid.useBreakpoint().md === false;
  return { sections, isNarrow };
}
