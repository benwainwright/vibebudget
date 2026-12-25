import { Segmented } from 'antd';
import type { TargetKind } from '@budget/core';
import type { useTargetForm } from '../useTargetForm.ts';

type KindChoiceProperties = Readonly<Pick<ReturnType<typeof useTargetForm>, 'kind' | 'setKind'>>;

export function KindChoice({ kind, setKind }: KindChoiceProperties) {
  return (
    <Segmented<TargetKind>
      block
      aria-label="How often"
      value={kind}
      onChange={setKind}
      options={[
        { value: 'weekly', label: 'Weekly' },
        { value: 'monthly', label: 'Monthly' },
        { value: 'yearly', label: 'Yearly' },
        { value: 'custom', label: 'Custom' },
      ]}
    />
  );
}
