import { PlayCircleOutlined } from '@ant-design/icons';
import type { Rule } from '@budget/core';
import { Button, Flex } from 'antd';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { ruleWarning } from '#src/pages/RulesPage/rule-warning.ts';

interface SaveButtonsProperties {
  readonly rule: Rule | null;
  readonly onCancel: () => void;
  readonly onDelete: (() => void) | undefined;
}

export function SaveButtons({ rule, onCancel, onDelete }: SaveButtonsProperties) {
  const save = rule ? 'Save' : 'Add';
  return (
    <FormButtons
      save={save}
      onCancel={onCancel}
      extra={
        <Flex gap={8}>
          {rule && onDelete && (
            <DeleteButton
              hasLabel
              label={`Delete ${rule.name}`}
              warning={ruleWarning(rule)}
              onConfirm={onDelete}
            />
          )}
          <Button htmlType="submit" value="apply" icon={<PlayCircleOutlined aria-hidden />}>
            {save} and apply
          </Button>
        </Flex>
      }
    />
  );
}
