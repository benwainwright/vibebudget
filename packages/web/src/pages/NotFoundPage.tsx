import { Flex } from 'antd';
import { Link } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';

export function NotFoundPage() {
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Page not found" />
      <Muted>
        There’s nothing at this address. It may have moved, or the link may be mistyped.
      </Muted>
      <Link to="/">Go to Home</Link>
    </Flex>
  );
}
