import { Subtitle } from '#src/components/core/Subtitle.tsx';
import type { ReactNode } from 'react';
import { Card, Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { ResponsiveContainer } from 'recharts';
import { HEIGHT } from './chart-style.ts';

interface ChartProperties {
  readonly title: string;
  readonly note: string;
  readonly legend?: ReactNode;
  readonly children: ReactNode;
}

export function Chart({ title, note, legend, children }: ChartProperties) {
  return (
    <Card size="small" styles={{ body: { padding: 16 } }}>
      <Flex vertical gap={12}>
        <Flex justify="space-between" align="start" gap={8} wrap>
          <Flex vertical>
            <Subtitle isUnderPage>{title}</Subtitle>
            <Muted small>{note}</Muted>
          </Flex>
          {legend}
        </Flex>
        <div role="group" aria-label={title}>
          <ResponsiveContainer width="100%" height={HEIGHT}>
            {children}
          </ResponsiveContainer>
        </div>
      </Flex>
    </Card>
  );
}
