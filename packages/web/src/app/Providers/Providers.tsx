import { type ReactNode, useState } from 'react';
import { type PersistOptions, createQueryClient } from '../query-client.ts';
import { ConfigProvider, App as AntApp } from 'antd';
import { valueFor } from '@budget/core';
import { THEMES } from '../theme.ts';
import enGB from 'antd/locale/en_GB';
import { NotificationHolder } from '../../notify/NotificationHolder/NotificationHolder.tsx';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { QueryClientProvider } from '@tanstack/react-query';

interface ProvidersProperties {
  children: ReactNode;
  env?: 'default' | 'test';
  persist?: PersistOptions;
}

export function Providers({ children, env: environment = 'default', persist }: ProvidersProperties) {
  const [client] = useState(createQueryClient);
  return (
    <ConfigProvider theme={valueFor(THEMES, environment)} locale={enGB} virtual={environment !== 'test'}>
      <AntApp>
        <NotificationHolder />
        {persist ? (
          <PersistQueryClientProvider client={client} persistOptions={persist}>
            {children}
          </PersistQueryClientProvider>
        ) : (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )}
      </AntApp>
    </ConfigProvider>
  );
}
