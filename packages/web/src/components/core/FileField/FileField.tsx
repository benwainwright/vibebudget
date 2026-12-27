import { required } from '@budget/core';
import { FolderOpenOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { Field } from '#src/components/core/Field.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import styles from './FileField.module.css';
import { useFileField } from './useFileField.ts';

interface FileFieldProperties {
  readonly label: string;
  readonly description: ReactNode;
  readonly accept: string;
  readonly error?: string | undefined;
  readonly file: File | null;
  readonly onChoose: (file: File | null) => void;
}

export function FileField({
  label,
  description,
  accept,
  error,
  file,
  onChoose,
}: FileFieldProperties) {
  const { input, open } = useFileField(file);
  return (
    <Field label={label} description={description} error={error}>
      {({ id, ...notes }) => (
        <div className={styles['chosen']}>
          <input
            ref={input}
            id={id}
            type="file"
            accept={accept}
            tabIndex={-1}
            className={styles['input']}
            onChange={(event) => {
              onChoose(required(event.currentTarget.files).item(0));
            }}
          />
          <Button {...notes} icon={<FolderOpenOutlined aria-hidden />} onClick={open}>
            Choose file<SpokenOnly> for {label}</SpokenOnly>
          </Button>
          <Muted>{file?.name ?? 'No file chosen'}</Muted>
        </div>
      )}
    </Field>
  );
}
