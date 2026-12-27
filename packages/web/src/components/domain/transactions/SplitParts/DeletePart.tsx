import { CloseOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import styles from './SplitParts.module.css';
import type { SplitPartsProperties } from './SplitParts.tsx';

interface DeletePartProperties extends Pick<SplitPartsProperties, 'parts' | 'onChange'> {
  readonly index: number;
}

export function DeletePart({ parts, onChange, index }: DeletePartProperties) {
  return (
    <Button
      type="text"
      className={String(styles['delete'])}
      icon={<CloseOutlined aria-hidden />}
      aria-label={`Delete part ${String(index + 1)}`}
      onClick={() => {
        onChange(parts.filter((_other, at) => at !== index));
      }}
    />
  );
}
