import { PlusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { HandEntry } from './useHandEntryForm.ts';

type AddPartButtonProperties = Readonly<Pick<HandEntry, 'addPart' | 'isSplitting'>>;

export function AddPartButton({ addPart, isSplitting }: AddPartButtonProperties) {
  return (
    <Button icon={<PlusOutlined aria-hidden />} onClick={addPart}>
      {isSplitting ? 'Add another part' : 'Split between categories or payees'}
    </Button>
  );
}
