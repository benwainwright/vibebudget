import { Alert, Flex } from 'antd';
import { DashboardCustomiser } from '../../components/DashboardCustomiser/DashboardCustomiser.tsx';
import { DashboardSections } from './DashboardSections/DashboardSections.tsx';
import { HomeHeader } from './HomeHeader/HomeHeader.tsx';
import { useDashboardPage } from './useDashboardPage.ts';

export function DashboardPage() {
  const { error, layout, customising, startCustomising, stopCustomising, saveLayout } = useDashboardPage();
  return (
    <Flex vertical gap={16}>
      <HomeHeader onCustomise={startCustomising} />
      {error && <Alert type="error" title={error.message} />}
      <DashboardSections layout={layout} onChoose={startCustomising} />
      <DashboardCustomiser open={customising} layout={layout} onChange={saveLayout} onClose={stopCustomising} />
    </Flex>
  );
}
