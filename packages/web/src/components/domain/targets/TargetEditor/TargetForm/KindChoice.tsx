import { Segmented } from 'antd';
import type { TargetKind } from '@budget/core';
import { Field } from '#src/components/core/Field.tsx';
import { buildNamedWithContent } from '#src/components/core/field-control.ts';
import type { useTargetForm } from './useTargetForm.ts';

type KindChoiceProperties = Readonly<Pick<ReturnType<typeof useTargetForm>, 'kind' | 'setKind'>>;

export function KindChoice({ kind, setKind }: KindChoiceProperties) {
  return (
    <Field label="How often">
      {(control) => (
        <Segmented<TargetKind>
          {...buildNamedWithContent(control)}
          block
          value={kind}
          onChange={setKind}
          options={[
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
      )}
    </Field>
  );
}
