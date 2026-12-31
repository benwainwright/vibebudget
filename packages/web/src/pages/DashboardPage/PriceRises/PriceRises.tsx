import { Flex } from 'antd';
import { Link } from 'react-router';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { PriceRiseRow } from './PriceRiseRow.tsx';
import { usePriceRises } from './usePriceRises.ts';

export function PriceRises() {
  const { risen, accept, dismiss } = usePriceRises();
  if (risen.length === 0) {
    return null;
  }
  return (
    <DashboardCard title="Price rises" extra={<Link to="/settings/scheduled">Scheduled</Link>}>
      <Flex component="ul" className="plain-list" vertical gap={12}>
        {risen.map((item) => (
          <PriceRiseRow key={item.series.id} item={item} accept={accept} dismiss={dismiss} />
        ))}
      </Flex>
    </DashboardCard>
  );
}
