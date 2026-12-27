import { Card, Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { AnswerButtons } from './AnswerButtons.tsx';
import { ChooseAccess } from './ChooseAccess.tsx';
import type { useConnectPage } from './useConnectPage.ts';

type Connection = ReturnType<typeof useConnectPage>;

interface AllowAppProperties extends Pick<Connection, 'canChange' | 'setCanChange' | 'answer'> {
  readonly app: NonNullable<Connection['app']>;
}

export function AllowApp({ app, canChange, setCanChange, answer }: Readonly<AllowAppProperties>) {
  return (
    <Card>
      <Flex vertical gap={16}>
        <Typography.Text>
          <strong>{app.name}</strong> wants to use your budget. Your answer goes to{' '}
          <strong>{app.host}</strong>. Only allow it if you just started this yourself.
        </Typography.Text>
        <ChooseAccess canChange={canChange} setCanChange={setCanChange} />
        <Muted small>
          If it can change your budget, it does so without asking you again, and that includes
          moving real money between your Monzo pots. You can stop its access at any time in
          Settings, Access from other programs.
        </Muted>
        <AnswerButtons answer={answer} />
      </Flex>
    </Card>
  );
}
