import { Button } from 'antd';
import { useState, type ReactNode } from 'react';

interface OpenedProperties {
  readonly by: string;
  readonly children: (isOpen: boolean, close: () => void) => ReactNode;
}

export function Opened({ by, children }: OpenedProperties) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {by}
      </Button>
      {children(isOpen, () => {
        setIsOpen(false);
      })}
    </>
  );
}
