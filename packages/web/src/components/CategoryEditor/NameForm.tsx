import { hasContent } from '#src/lib/has-content.ts';
import type { ReactNode } from 'react';
import { Flex, Button } from 'antd';

interface NameFormProperties {
  readonly name: string;
  readonly submit: string;
  readonly onSubmit: (name: string) => void;
  readonly onClose: () => void;
  readonly remove?: ReactNode;
  readonly children: ReactNode;
}

export function NameForm({ name, submit, onSubmit, onClose, remove, children }: NameFormProperties) {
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
          {hasContent(remove) && <div style={{ marginInlineEnd: 'auto' }}>{remove}</div>}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" htmlType="submit" disabled={name.trim() === ''}>
            {submit}
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
