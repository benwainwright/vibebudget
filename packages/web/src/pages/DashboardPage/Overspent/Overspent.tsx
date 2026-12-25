import { Alert, Flex } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { DashboardCard } from '../DashboardCard/DashboardCard.tsx';
import { OverspentLine } from './OverspentLine/OverspentLine.tsx';
import { useOverspent } from './useOverspent.ts';

export function Overspent() {
  const { error, over } = useOverspent();
  if (!error && over.length === 0) return null;
  return (
    <DashboardCard title="Overspent" extra={<Muted small>This month</Muted>}>
      {error ? (
        <Alert type="error" title={error.message} />
      ) : (
        <Flex vertical gap={8} data-testid="overspent">
          {over.map((line) => (
            <OverspentLine key={line.id} line={line} />
          ))}
        </Flex>
      )}
    </DashboardCard>
  );
}
