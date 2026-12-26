import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import type { ReactNode } from 'react';
import { Flex } from 'antd';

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
        <FormButtons save={submit} onCancel={onClose} isDisabled={name.trim() === ''} extra={remove} />
      </Flex>
    </form>
  );
}
