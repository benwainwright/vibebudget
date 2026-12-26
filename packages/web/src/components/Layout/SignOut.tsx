import { LogoutOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { LayoutProperties } from './Layout.tsx';

export function SignOut({ onSignOut }: LayoutProperties) {
  return (
    <Button type="text" icon={<LogoutOutlined aria-hidden />} onClick={onSignOut}>
      Sign out
    </Button>
  );
}
