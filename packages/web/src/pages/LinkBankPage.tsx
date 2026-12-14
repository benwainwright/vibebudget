import { BANK_PROVIDER_NAMES, type BankProviderId } from '@budget/core';
import {
  Alert,
  Avatar,
  Button,
  Group,
  Loader,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { client, unwrap } from '../api.ts';
import { notifyError } from '../notify.ts';
import { useBankStatus } from '../queries.ts';

const COUNTRIES = [
  { value: 'GB', label: 'United Kingdom' },
  { value: 'IE', label: 'Ireland' },
  { value: 'DE', label: 'Germany' },
  { value: 'FR', label: 'France' },
  { value: 'ES', label: 'Spain' },
  { value: 'IT', label: 'Italy' },
  { value: 'NL', label: 'Netherlands' },
  { value: 'BE', label: 'Belgium' },
  { value: 'SE', label: 'Sweden' },
  { value: 'DK', label: 'Denmark' },
  { value: 'NO', label: 'Norway' },
  { value: 'FI', label: 'Finland' },
  { value: 'PL', label: 'Poland' },
  { value: 'PT', label: 'Portugal' },
];

/** Where the browser goes to approve access. Wrapped so tests can intercept it. */
export const browser = { go: (url: string) => window.location.assign(url) };

export function LinkBankPage() {
  const status = useBankStatus();
  const providers = status.data?.providers ?? [];
  const [chosen, setChosen] = useState<BankProviderId | null>(null);
  const provider = chosen ?? providers[0];
  if (provider) return <ChooseBank providers={providers} provider={provider} onProviderChange={setChosen} />;
  if (status.data) return <Alert color="gray">Bank syncing is not set up on the server.</Alert>;
  return <Loader />;
}

function ChooseBank({
  providers,
  provider,
  onProviderChange,
}: {
  providers: BankProviderId[];
  provider: BankProviderId;
  onProviderChange: (provider: BankProviderId) => void;
}) {
  const [country, setCountry] = useState('GB');
  const [search, setSearch] = useState('');
  const [starting, setStarting] = useState<string | null>(null);
  const institutions = useQuery({
    queryKey: ['institutions', provider, country],
    queryFn: () => unwrap(client.bank.institutions.$get({ query: { country, provider } })),
  });

  const start = async (institutionId: string) => {
    setStarting(institutionId);
    try {
      const { link } = await unwrap(
        client.bank.links.$post({ json: { institutionId, redirectOrigin: window.location.origin, provider } }),
      );
      browser.go(link);
    } catch (error) {
      notifyError(error as Error);
      setStarting(null);
    }
  };

  const matches = institutions.data?.filter((institution) =>
    institution.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <Stack>
      <Title order={2}>Link a bank account</Title>
      <Text c="dimmed" size="sm">
        You'll be sent to your bank to approve read-only access through {BANK_PROVIDER_NAMES[provider]}. Banks
        usually allow 90 to 180 days of access before you need to approve again.
      </Text>
      {providers.length > 1 && (
        <SegmentedControl
          aria-label="Provider"
          value={provider}
          onChange={(value) => onProviderChange(value as BankProviderId)}
          data={providers.map((value) => ({ value, label: BANK_PROVIDER_NAMES[value] }))}
          w="fit-content"
        />
      )}
      <Group grow>
        <Select
          label="Country"
          data={COUNTRIES}
          value={country}
          onChange={(value) => setCountry(value as string)}
          allowDeselect={false}
          searchable
        />
        <TextInput label="Search banks" value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
      </Group>
      {institutions.isPending && <Loader />}
      {institutions.error && <Alert color="red">{institutions.error.message}</Alert>}
      {matches?.length === 0 && <Text c="dimmed">No banks match.</Text>}
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        {matches?.map((institution) => (
          <UnstyledButton
            key={institution.id}
            onClick={() => start(institution.id)}
            disabled={starting !== null}
            p="sm"
            style={{ border: '1px solid var(--mantine-color-gray-3)', borderRadius: 8 }}
          >
            <Group>
              <Avatar src={institution.logo} alt="" radius="sm" />
              <Text fw={500}>{institution.name}</Text>
              {starting === institution.id && <Loader size="xs" />}
            </Group>
          </UnstyledButton>
        ))}
      </SimpleGrid>
      <Group>
        <Button variant="subtle" component="a" href="/accounts">
          Cancel
        </Button>
      </Group>
    </Stack>
  );
}
