import { Flex, Button } from 'antd';
import { PasswordField } from '../../../../components/PasswordField/PasswordField.tsx';
import { usePasswordForm } from './usePasswordForm.ts';

export function PasswordForm() {
  const { current, setCurrent, password, setPassword, save, submit } = usePasswordForm();
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16} align="start">
        <PasswordField label="Current password" value={current} onChange={setCurrent} />
        <PasswordField label="New password" value={password} onChange={setPassword} isNew />
        <Button type="primary" htmlType="submit" loading={save.isPending}>
          Change password
        </Button>
      </Flex>
    </form>
  );
}
