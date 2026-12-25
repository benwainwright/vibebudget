import type { ReactNode } from 'react';
import { Button } from 'antd';

export function RowTool({ label, icon, disabled, onClick }: { label: string; icon: ReactNode; disabled: boolean; onClick: () => void }) {
  return (
    <span className="row-tool">
      <Button type="text" size="small" icon={icon} aria-label={label} title={label} disabled={disabled} onClick={onClick} />
    </span>
  );
}
