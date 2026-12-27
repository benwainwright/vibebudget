import { Flex, Checkbox, Button } from 'antd';
import { TextField } from '#src/components/TextField.tsx';
import { KeyOutlined } from '@ant-design/icons';
import type { useAccessTokens } from './useAccessTokens.ts';
import { useTokenForm } from './useTokenForm.ts';

type TokenFormProperties = Readonly<Pick<ReturnType<typeof useAccessTokens>, 'name' | 'setName' | 'canChange' | 'setCanChange' | 'create'>>;

export function TokenForm({ name, setName, canChange, setCanChange, create }: TokenFormProperties) {
  const { problem, submit } = useTokenForm({ name, create });
  return (
    <Flex gap={12} align="center" wrap>
      <TextField label="Name" placeholder="e.g. Statement check" value={name} onChange={setName} maxLength={100} error={problem} />
      <Checkbox
        checked={canChange}
        onChange={(event) => {
          setCanChange(event.target.checked);
        }}
        style={{ marginBottom: 6 }}
      >
        Can change data
      </Checkbox>
      <Button type="primary" icon={<KeyOutlined aria-hidden />} loading={create.isPending} onClick={submit}>
        Add
      </Button>
    </Flex>
  );
}
