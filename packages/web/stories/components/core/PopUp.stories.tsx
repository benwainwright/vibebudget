import { buildOpensPopUp } from '#src/components/core/PopUp/opens-pop-up.ts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'antd';
import { useRef } from 'react';
import { PopUp } from '#src/components/core/PopUp/PopUp.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

function Opened() {
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <Remembered start={false}>
      {(isOpen, setIsOpen) => (
        <PopUp
          label="About this amount"
          content="What’s left after every payment this month."
          placement="bottomLeft"
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          opener={opener}
        >
          <Button ref={opener} {...buildOpensPopUp(isOpen)}>
            Why this amount?
          </Button>
        </PopUp>
      )}
    </Remembered>
  );
}

const meta = { component: Opened } satisfies Meta<typeof Opened>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
