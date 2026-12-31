import { hasText } from '@budget/core';
import { Card, Flex, Tag } from 'antd';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { PotControls } from './PotControls.tsx';
import { usePotsPanel } from './usePotsPanel.ts';

export function PotsPanel() {
  const { status, ...controls } = usePotsPanel();
  const { data } = status;
  if (!data) {
    return status.isLoadingError ? <LoadFailed what="your pots" /> : <Loading />;
  }
  const { accountId, enabled } = data.settings;
  if (!hasText(accountId)) {
    return (
      <EmptyPage action={<ButtonLink to="/settings/accounts/link">Link Monzo</ButtonLink>}>
        Link a Monzo account to keep its pots in step with your budget.
      </EmptyPage>
    );
  }
  return (
    <Card data-testid="pots">
      <Flex vertical gap={12}>
        <div>
          <Tag color={enabled ? 'green' : 'default'}>{enabled ? 'Moving money' : 'Preview only'}</Tag>
        </div>
        <PotControls {...controls} data={data} />
      </Flex>
    </Card>
  );
}
