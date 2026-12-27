import { ClientSteps } from './ClientSteps.tsx';
import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { Flex } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';
import { useMonzoClientForm } from './useMonzoClientForm.ts';

export function MonzoClientForm() {
  const { clientId, setClientId, clientSecret, setClientSecret, save, problems, show, submit } = useMonzoClientForm();

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <ClientSteps />
        <TextField label="Client ID" value={clientId} onChange={setClientId} maxLength={200} error={show(problems['clientId'])} />
        <TextField
          label="Client secret"
          type="password"
          value={clientSecret}
          onChange={setClientSecret}
          maxLength={500}
          error={show(problems['clientSecret'])}
        />
        <ConnectedButton
          type="primary"
          htmlType="submit"
          loading={save.isPending}
          disabled={clientId === '' || clientSecret === ''}
          style={{ alignSelf: 'start' }}
        >
          Save
        </ConnectedButton>
      </Flex>
    </form>
  );
}
