import type { Dispatch, SetStateAction } from 'react';
import type { Pot } from '@budget/core';
import { Dropdown, Checkbox, Button } from 'antd';
import { SettingOutlined } from '@ant-design/icons';

interface PotChoiceProperties {
  readonly choosing: boolean;
  readonly setChoosing: Dispatch<SetStateAction<boolean>>;
  readonly allPots: Pot[];
  readonly hidden: Set<string>;
  readonly toggle: (potId: string) => void;
}

export function PotChoice({ choosing, setChoosing, allPots, hidden, toggle }: PotChoiceProperties) {
  return (
    <Dropdown
      trigger={['click']}
      open={choosing}
      onOpenChange={(open, info) => {
        if (info.source === 'trigger') setChoosing(open);
      }}
      menu={{
        items: [
          { type: 'group', label: 'Show in the sidebar' },
          ...allPots.map((pot) => ({
            key: pot.id,
            label: (
              <Checkbox checked={!hidden.has(pot.id)} tabIndex={-1}>
                {pot.name}
              </Checkbox>
            ),
          })),
        ],
        onClick: ({ key, domEvent }) => {
          domEvent.preventDefault();
          toggle(key);
        },
      }}
    >
      <Button type="text" size="small" icon={<SettingOutlined aria-hidden />} aria-label="Choose which pots show" />
    </Dropdown>
  );
}
