import { Flex } from 'antd';
import { DashboardCustomiser } from '#src/components/features/home/DashboardCustomiser/DashboardCustomiser.tsx';
import { DashboardSections } from './DashboardSections/DashboardSections.tsx';
import { HiddenCards } from './HiddenCards.tsx';
import { HomeHeader } from './HomeHeader/HomeHeader.tsx';
import { useDashboardPage } from './useDashboardPage.ts';

export function DashboardPage() {
  const { layout, shownOrder, chosen, hasFailed, customising, saving, startCustomising, stopCustomising, saveLayout } = useDashboardPage();
  return (
    <Flex vertical gap={16}>
      <HomeHeader onCustomise={startCustomising} />
      <DashboardSections layout={layout} categories={chosen} hasFailed={hasFailed} onChoose={startCustomising} />
      <HiddenCards hidden={layout.hidden} onChoose={startCustomising} />
      <DashboardCustomiser
        open={customising}
        layout={layout}
        shownOrder={shownOrder}
        saving={saving}
        onChange={saveLayout}
        onClose={stopCustomising}
      />
    </Flex>
  );
}
