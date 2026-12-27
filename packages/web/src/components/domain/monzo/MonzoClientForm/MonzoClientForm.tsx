import { ClientSteps } from './ClientSteps.tsx';
import { Flex, Typography, Button } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';
import { useMonzoClientForm } from './useMonzoClientForm.ts';

export function MonzoClientForm() {
  const { clientId, setClientId, clientSecret, setClientSecret, save, problems, show, submit } =
    useMonzoClientForm();

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <Typography.Text>
          Monzo lets you use your own account with apps through a “client” that you make. It’s free
          and takes a couple of minutes.
        </Typography.Text>
        <ClientSteps />
        <TextField
          label="Client ID"
          value={clientId}
          onChange={setClientId}
          maxLength={200}
          error={show(problems['clientId'])}
        />
        <TextField
          label="Client secret"
          type="password"
          value={clientSecret}
          onChange={setClientSecret}
          maxLength={500}
          error={show(problems['clientSecret'])}
        />
        <Button
          type="primary"
          htmlType="submit"
          loading={save.isPending}
          style={{ alignSelf: 'start' }}
        >
          Save
        </Button>
      </Flex>
    </form>
  );
}
