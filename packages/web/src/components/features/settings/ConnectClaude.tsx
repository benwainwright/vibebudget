import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { Card, Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';

export function ConnectClaude() {
  const address = `${location.origin}/api/mcp`;
  return (
    <Card title={<CardTitle>Use your budget from Claude</CardTitle>}>
      <Flex vertical gap={12}>
        <Typography.Text>
          In Claude’s settings, open Connectors, add a custom connector with this address, then
          connect it and say what it can do here.
        </Typography.Text>
        <Typography.Text code copyable={{ text: address }} data-testid="mcp-address">
          {address}
        </Typography.Text>
        <Muted small>
          Once connected, Claude shows in the list below, where you can stop its access.
        </Muted>
      </Flex>
    </Card>
  );
}
