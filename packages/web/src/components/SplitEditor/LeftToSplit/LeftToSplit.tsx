import { Flex, Button, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { toDecimalString } from '@budget/core';
import { money } from '../../../lib/format.ts';
import type { useSplitEditor } from '../useSplitEditor.ts';

type LeftToSplitProperties = Readonly<Pick<ReturnType<typeof useSplitEditor>, 'setLines' | 'lines' | 'left'>>;

export function LeftToSplit({ setLines, lines, left }: LeftToSplitProperties) {
  return (
    <Flex justify="space-between" align="center">
      <Button
        size="small"
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          setLines([...lines, { choice: null, amount: left > 0 ? toDecimalString(left) : '', payee: '' }]);
        }}
      >
        Add part
      </Button>
      <Typography.Text type={left === 0 ? 'success' : 'danger'} data-testid="split-left">
        {left === 0 ? 'All allocated' : left > 0 ? `${money(left)} left to allocate` : `${money(-left)} too much`}
      </Typography.Text>
    </Flex>
  );
}
