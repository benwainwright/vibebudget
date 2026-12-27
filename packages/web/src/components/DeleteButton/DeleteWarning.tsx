import type { Dispatch, SetStateAction } from 'react';
import { Flex, Typography, Button } from 'antd';
import type { Properties } from './DeleteButton.tsx';

interface DeleteWarningProperties extends Pick<Properties, 'warning' | 'children' | 'onConfirm'> {
  readonly setOpened: Dispatch<SetStateAction<boolean>>;
}

export function DeleteWarning({ warning, children, onConfirm, setOpened }: DeleteWarningProperties) {
  return (
    <Flex vertical gap={8} style={{ maxWidth: 280 }}>
      <Typography.Text>{warning}</Typography.Text>
      {children}
      <Flex gap={8} justify="end">
        <Button
          size="small"
          onClick={() => {
            setOpened(false);
          }}
        >
          Cancel
        </Button>
        <Button
          size="small"
          danger
          type="primary"
          onClick={() => {
            setOpened(false);
            onConfirm();
          }}
        >
          Delete
        </Button>
      </Flex>
    </Flex>
  );
}
