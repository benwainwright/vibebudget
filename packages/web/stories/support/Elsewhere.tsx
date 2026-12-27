import { Flex } from 'antd';
import { Link, useLocation } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';

export function Elsewhere({ home }: { readonly home: string }) {
  const { pathname } = useLocation();
  return (
    <Flex vertical gap={8}>
      <Muted>In the app, this opens {pathname}. Each story shows one page only.</Muted>
      <Link to={home}>Back to this story’s page</Link>
    </Flex>
  );
}
