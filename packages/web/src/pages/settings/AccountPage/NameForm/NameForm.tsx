import type { Me } from '@budget/core';

import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { Flex } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';
import { useNameForm } from './useNameForm.ts';

export interface NameFormProperties {
  readonly me: Me;
}

export function NameForm({ me }: NameFormProperties) {
  const { name, setName, save, problems, show, submit } = useNameForm({ me });
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16} align="start">
        <TextField
          label="Name"
          description="What you sign in with. Capitals don’t matter."
          value={name}
          onChange={setName}
          maxLength={100}
          error={show(problems['name'])}
        />
        <ConnectedButton type="primary" htmlType="submit" loading={save.isPending} disabled={name.trim() === me.name}>
          Save
        </ConnectedButton>
      </Flex>
    </form>
  );
}
