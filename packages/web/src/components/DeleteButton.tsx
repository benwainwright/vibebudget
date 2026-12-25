import { definedOnly } from '@budget/core';
import { DeleteOutlined } from '@ant-design/icons';
import { Button, Flex, Popover, Typography } from 'antd';
import { cloneElement, useState, type ReactNode } from 'react';

interface Properties {
  label: string;
  warning: ReactNode;
  onConfirm: () => void;
  disabled?: boolean;
  children?: ReactNode;
}

export function DeleteButton({ label, warning, onConfirm, disabled, children }: Properties) {
  const [opened, setOpened] = useState(false);
  const [used, setUsed] = useState(false);
  const button = <Button type="text" icon={<DeleteOutlined aria-hidden />} aria-label={label} {...definedOnly({ disabled })} />;
  if (!used) {
    return cloneElement(button, {
      onClick: () => {
        setUsed(true);
        setOpened(true);
      },
    });
  }
  return (
    <Popover
      open={opened}
      onOpenChange={setOpened}
      trigger="click"
      destroyOnHidden
      placement="bottomRight"
      content={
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
              Keep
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
      }
    >
      {button}
    </Popover>
  );
}
