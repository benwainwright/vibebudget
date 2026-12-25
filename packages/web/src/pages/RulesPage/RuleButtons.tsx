import { EditOutlined } from '@ant-design/icons';
import type { Rule } from '@budget/core';
import { Button, Flex } from 'antd';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { DeleteButton } from '../../components/DeleteButton/DeleteButton.tsx';
import type { Rules } from './useRulesPage.ts';

interface RuleButtonsProperties extends Pick<Rules, 'setEditing' | 'remove'> {
  readonly rule: Rule;
}

export function RuleButtons({ rule, setEditing, remove }: Readonly<RuleButtonsProperties>) {
  return (
    <Flex gap={4} justify="flex-end">
      <Button
        type="text"
        icon={<EditOutlined aria-hidden />}
        aria-label={`Edit ${rule.name}`}
        disabled={isUnsaved(rule.id)}
        onClick={() => {
          setEditing(rule);
        }}
      />
      <DeleteButton
        label={`Delete ${rule.name}`}
        warning={`Delete the rule ${rule.name}? Transactions it already categorised keep their category.`}
        disabled={isUnsaved(rule.id)}
        onConfirm={() => {
          remove.mutate(rule.id);
        }}
      />
    </Flex>
  );
}
