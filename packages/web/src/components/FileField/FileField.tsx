import { required } from '@budget/core';
import { FolderOpenOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { Field } from '#src/components/Field.tsx';
import { Muted } from '#src/components/Muted.tsx';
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

export function FileField({ label, description, accept, error, file, onChoose }: FileFieldProperties) {
  const { input, open } = useFileField();
  return (
    <Field label={label} description={description} error={error}>
      {(id) => (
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
          <Button icon={<FolderOpenOutlined aria-hidden />} onClick={open}>
            Choose file
          </Button>
          <Muted>{file?.name ?? 'No file chosen'}</Muted>
        </div>
      )}
    </Field>
  );
}
