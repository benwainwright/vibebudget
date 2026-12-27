import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { definedOnly, type Minor } from '@budget/core';
import { Flex, Typography } from 'antd';
import { money } from '#src/lib/format.ts';

interface SummaryLineProperties {
  readonly label: string;
  readonly amount: Minor | null;
  readonly strong?: boolean;
}

export function SummaryLine({ label, amount, strong = false }: SummaryLineProperties) {
  return (
    <Flex justify="space-between" gap={12}>
      <dt>{label}</dt>
      <dd>
        <Typography.Text
          strong={strong}
          {...definedOnly({ type: strong && amount !== null && amount < 0 ? 'danger' : undefined })}
        >
          {amount === null ? (
            <>
              <span aria-hidden>—</span>
              <SpokenOnly>Not known</SpokenOnly>
            </>
          ) : (
            money(amount)
          )}
        </Typography.Text>
      </dd>
    </Flex>
  );
}
