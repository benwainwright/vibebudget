import { required } from '@budget/core';
import { Field } from '#src/components/Field.tsx';
import type { useDataPage } from './useDataPage.ts';

type ExportFileProperties = Readonly<Pick<ReturnType<typeof useDataPage>, 'imports' | 'setFile'>>;

export function ExportFile({ imports, setFile }: ExportFileProperties) {
  return (
    <Field label="Export file" description="Choose a budget-….json file">
      {(id) => (
        <input
          key={imports}
          id={id}
          type="file"
          accept="application/json,.json"
          onChange={(event) => {
            setFile(required(event.currentTarget.files).item(0));
          }}
        />
      )}
    </Field>
  );
}
