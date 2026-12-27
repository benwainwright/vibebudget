import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { Flex } from 'antd';
import { PasswordField } from '#src/components/core/PasswordField.tsx';
import { usePasswordForm } from './usePasswordForm.ts';

export function PasswordForm() {
  const { current, setCurrent, password, setPassword, save, problems, show, submit } = usePasswordForm();
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16} align="start">
        <PasswordField label="Current password" value={current} onChange={setCurrent} error={show(problems['current'])} />
        <PasswordField label="New password" value={password} onChange={setPassword} error={show(problems['password'])} isNew />
        <ConnectedButton type="primary" htmlType="submit" loading={save.isPending} disabled={current === '' || password === ''}>
          Save
        </ConnectedButton>
      </Flex>
    </form>
  );
}
