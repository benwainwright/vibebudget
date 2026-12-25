import type { ReactNode } from 'react';
import { Flex, Button } from 'antd';

export function NameForm({
  name,
  submit,
  onSubmit,
  onClose,
  remove,
  children,
}: {
  name: string;
  submit: string;
  onSubmit: (name: string) => void;
  onClose: () => void;
  remove?: ReactNode;
  children: ReactNode;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onClose();
        onSubmit(name.trim());
      }}
    >
      <Flex vertical gap={16}>
        {children}
        <Flex gap={8} justify="end">
          {remove && <div style={{ marginInlineEnd: 'auto' }}>{remove}</div>}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" htmlType="submit" disabled={name.trim() === ''}>
            {submit}
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
