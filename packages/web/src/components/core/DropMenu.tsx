import { Dropdown, type DropdownProps } from 'antd';

export function DropMenu(properties: Readonly<Omit<DropdownProps, 'autoFocus' | 'trigger'>>) {
  return <Dropdown autoFocus trigger={['click']} {...properties} />;
}
