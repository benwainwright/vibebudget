import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { OverspentLine } from './OverspentLine.tsx';
import { useOverspent } from './useOverspent.ts';

export function Overspent() {
  const { error, over } = useOverspent();
  if (!error && over.length === 0) {
    return null;
  }
  return (
    <DashboardCard title="Overspent categories" extra={<Muted small>This month</Muted>}>
      {error ? (
        <LoadFailed what="what’s overspent" />
      ) : (
        <Flex component="ul" className="plain-list" vertical gap={8} data-testid="overspent">
          {over.map((line) => (
            <OverspentLine key={line.id} line={line} />
          ))}
        </Flex>
      )}
    </DashboardCard>
  );
}
