import { LeftOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

interface BackLinkProperties {
  readonly to: string;
  readonly children: ReactNode;
}

export function BackLink({ to, children }: BackLinkProperties) {
  return (
    <Link to={to}>
      <LeftOutlined aria-hidden /> {children}
    </Link>
  );
}
