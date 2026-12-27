import type { ReactNode } from 'react';

import styles from './SideLink.module.css';
import { Link } from 'react-router';
import { useSideLink } from './useSideLink.ts';

interface SideLinkProperties {
  readonly to: string;
  readonly active: boolean;
  readonly label: ReactNode;
  readonly right?: ReactNode;
  readonly onClick?: (() => void) | undefined;
  readonly onMouseEnter?: () => void;
}

export function SideLink({ to, active, label, right, onClick, onMouseEnter }: SideLinkProperties) {
  const { token } = useSideLink();
  return (
    <Link
      to={to}
      className={styles['sideLink']}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 8,
        padding: '6px 12px',
        borderRadius: token.borderRadius,
        color: active ? token.colorTextLightSolid : token.colorText,
        background: active ? token.colorPrimary : undefined,
      }}
    >
      <span>{label}</span>
      {right}
    </Link>
  );
}
