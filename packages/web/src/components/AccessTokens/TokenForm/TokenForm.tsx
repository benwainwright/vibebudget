import { Flex, Checkbox, Button } from 'antd';
import { TextField } from '../../TextField/TextField.tsx';
import { KeyOutlined } from '@ant-design/icons';
import type { useAccessTokens } from '../useAccessTokens.ts';

type TokenFormProperties = Readonly<Pick<ReturnType<typeof useAccessTokens>, 'name' | 'setName' | 'canChange' | 'setCanChange' | 'create'>>;

export function TokenForm({ name, setName, canChange, setCanChange, create }: TokenFormProperties) {
  return (
    <Flex gap={12} align="end" wrap>
      <TextField label="Token name" placeholder="e.g. Statement check" value={name} onChange={setName} maxLength={100} />
      <Checkbox
        checked={canChange}
        onChange={(event) => {
          setCanChange(event.target.checked);
        }}
        style={{ marginBottom: 6 }}
      >
        Can change data
      </Checkbox>
      <Button
        type="primary"
        icon={<KeyOutlined aria-hidden />}
        disabled={name.trim() === ''}
        loading={create.isPending}
        onClick={() => {
          create.mutate();
        }}
      >
        Make a token
      </Button>
    </Flex>
  );
}
