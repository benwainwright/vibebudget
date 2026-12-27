import { Tips } from '#src/components/Tips/Tips.tsx';
import { type ReactNode } from 'react';
import { type PersistOptions } from '#src/app/query-client.ts';
import { ConfigProvider, App as AntApp } from 'antd';
import { valueFor } from '@budget/core';
import { THEMES } from '#src/app/theme.ts';
import enGB from 'antd/locale/en_GB';
import 'dayjs/locale/en-gb';
import { NotificationHolder } from '#src/notify/NotificationHolder/NotificationHolder.tsx';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { OnceRestored } from './OnceRestored.tsx';
import { useProviders } from './useProviders.ts';

interface ProvidersProperties {
  readonly children: ReactNode;
  readonly env?: 'default' | 'test';
  readonly persist?: PersistOptions;
}

export function Providers({ children, env: environment = 'default', persist }: ProvidersProperties) {
  const { client } = useProviders();
  return (
    <ConfigProvider theme={valueFor(THEMES, environment)} locale={enGB} virtual={environment !== 'test'}>
      <AntApp>
        <NotificationHolder />
        <Tips />
        {persist ? (
          <PersistQueryClientProvider client={client} persistOptions={persist}>
            <OnceRestored>{children}</OnceRestored>
          </PersistQueryClientProvider>
        ) : (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )}
      </AntApp>
    </ConfigProvider>
  );
}
