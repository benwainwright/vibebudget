import type { ReactNode } from 'react';
import { theme } from 'antd';
import { Link } from 'react-router';

export function SideLink({
  to,
  active,
  label,
  right,
  onClick,
  onMouseEnter,
}: {
  to: string;
  active: boolean;
  label: ReactNode;
  right?: ReactNode;
  onClick?: (() => void) | undefined;
  onMouseEnter?: () => void;
}) {
  const { token } = theme.useToken();
  return (
    <Link
      to={to}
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
