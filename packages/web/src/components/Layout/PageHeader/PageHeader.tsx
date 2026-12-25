import { Layout as AppLayout, Typography, Button } from 'antd';
import { OnDark } from '../OnDark/OnDark.tsx';
import { LogoutOutlined } from '@ant-design/icons';
import type { LayoutProperties } from '../Layout.tsx';

type PageHeaderProperties = Readonly<Pick<LayoutProperties, 'onSignOut'>>;

export function PageHeader({ onSignOut }: PageHeaderProperties) {
  return (
    <AppLayout.Header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        paddingTop: 'env(safe-area-inset-top)',
        height: 'calc(64px + env(safe-area-inset-top))',
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}
    >
      <OnDark>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Budget
        </Typography.Title>
        <Button type="text" icon={<LogoutOutlined aria-hidden />} onClick={onSignOut}>
          Sign out
        </Button>
      </OnDark>
    </AppLayout.Header>
  );
}
