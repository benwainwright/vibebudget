import type { Dispatch, SetStateAction } from 'react';
import type { Pot } from '@budget/core';
import { DropMenu } from '#src/components/core/DropMenu.tsx';
import { Button, Checkbox, Flex } from 'antd';
import { SettingOutlined } from '@ant-design/icons';

interface PotChoiceProperties {
  readonly choosing: boolean;
  readonly setChoosing: Dispatch<SetStateAction<boolean>>;
  readonly allPots: Pot[];
  readonly hidden: Set<string>;
  readonly toggle: (potId: string) => void;
}

const potItem = (pot: Pot, isShown: boolean) => ({
  key: pot.id,
  role: 'menuitemcheckbox',
  'aria-checked': isShown,
  label: (
    <Flex gap={8}>
      <span inert>
        <Checkbox checked={isShown} />
      </span>
      {pot.name}
    </Flex>
  ),
});

export function PotChoice({ choosing, setChoosing, allPots, hidden, toggle }: PotChoiceProperties) {
  return (
    <DropMenu
      open={choosing}
      onOpenChange={(open, info) => {
        if (info.source === 'trigger') {
          setChoosing(open);
        }
      }}
      menu={{
        items: [
          { type: 'group', label: 'Show in the sidebar' },
          ...allPots.map((pot) => potItem(pot, !hidden.has(pot.id))),
        ],
        onClick: ({ key, domEvent }) => {
          domEvent.preventDefault();
          toggle(key);
        },
      }}
    >
      <Button
        type="text"
        size="small"
        icon={<SettingOutlined aria-hidden />}
        aria-label="Choose which pots show"
      />
    </DropMenu>
  );
}
