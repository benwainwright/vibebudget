import type { Me } from '@budget/core';

import { Flex, Button } from 'antd';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import { useNameForm } from './useNameForm.ts';

export interface NameFormProperties {
  readonly me: Me;
}

export function NameForm({ me }: NameFormProperties) {
  const { name, setName, save, submit } = useNameForm({ me });
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16} align="start">
        <TextField
          label="Name"
          description="What you sign in with. Capitals don’t matter."
          value={name}
          onChange={setName}
          maxLength={100}
          required
        />
        <Button type="primary" htmlType="submit" loading={save.isPending} disabled={name.trim() === me.name}>
          Save name
        </Button>
      </Flex>
    </form>
  );
}
