import { PlayCircleOutlined } from '@ant-design/icons';
import type { Rule } from '@budget/core';
import { Button, Flex } from 'antd';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { describeRuleWarning } from '#src/pages/RulesPage/rule-warning.ts';

interface SaveButtonsProperties {
  readonly rule: Rule | null;
  readonly entered: readonly unknown[];
  readonly onCancel: () => void;
  readonly onDelete: (() => void) | undefined;
}

export function SaveButtons({ rule, entered, onCancel, onDelete }: SaveButtonsProperties) {
  const save = rule ? 'Save' : 'Add';
  return (
    <FormButtons
      save={save}
      entered={entered}
      onCancel={onCancel}
      extra={
        <Flex gap={8}>
          {rule && onDelete && (
            <DeleteButton hasLabel label={`Delete ${rule.name}`} warning={describeRuleWarning(rule)} onConfirm={onDelete} />
          )}
          <Button htmlType="submit" value="apply" icon={<PlayCircleOutlined aria-hidden />}>
            {save} and apply
          </Button>
        </Flex>
      }
    />
  );
}
