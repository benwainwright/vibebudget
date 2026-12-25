import { ClientSteps } from './ClientSteps/ClientSteps.tsx';
import { Flex, Typography, Button } from 'antd';
import { TextField } from '../TextField/TextField.tsx';
import { useMonzoClientForm } from './useMonzoClientForm.ts';

export function MonzoClientForm() {
  const { clientId, setClientId, clientSecret, setClientSecret, save, submit } = useMonzoClientForm();

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <Typography.Text>
          Monzo lets you use your own account with apps through a “client” that you make. It’s free and takes a couple of minutes.
        </Typography.Text>
        <ClientSteps />
        <TextField label="Client ID" value={clientId} onChange={setClientId} maxLength={200} required />
        <TextField label="Client secret" type="password" value={clientSecret} onChange={setClientSecret} maxLength={500} required />
        <Button type="primary" htmlType="submit" loading={save.isPending} style={{ alignSelf: 'start' }}>
          Save
        </Button>
      </Flex>
    </form>
  );
}
