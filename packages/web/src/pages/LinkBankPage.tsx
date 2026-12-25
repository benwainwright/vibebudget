import { BANK_PROVIDER_NAMES, type BankProviderId } from '@budget/core';
import { Alert, Avatar, Button, Card, Flex, Segmented, Spin, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { client, unwrap } from '../api.ts';
import { notifyError } from '../notify.ts';
import { MonzoClientForm } from '../components/MonzoClientForm.tsx';
import { useBankStatus, useMe } from '../queries.ts';
import { Muted, PageHeader, SelectField, TextField } from '../ui.tsx';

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
  // Anyone but the first person has to set Monzo up before it can be linked.
  const me = useMe();
  const needsMonzoClient = me.data?.ownMonzoClient === false;
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Link a bank account" />
      {needsMonzoClient && (
        <Card title="Set up Monzo" style={{ maxWidth: 720 }}>
          <MonzoClientForm />
        </Card>
      )}
      <Banks quiet={me.isPending || needsMonzoClient} />
      <div>
        <Button type="text" href="/accounts">
          Cancel
        </Button>
      </div>
    </Flex>
  );
}

/** The banks to choose from. `quiet` when there's something else to do if there are none. */
function Banks({ quiet }: { quiet: boolean }) {
  const status = useBankStatus();
  const providers = status.data?.providers ?? [];
  const [chosen, setChosen] = useState<BankProviderId | null>(null);
  const provider = chosen ?? providers[0];
  if (provider) return <ChooseBank providers={providers} provider={provider} onProviderChange={setChosen} />;
  if (status.data) return quiet ? null : <Alert type="info" title="Bank syncing is not set up on the server." />;
  return <Spin />;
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
      const { link } = await unwrap(client.bank.links.$post({ json: { institutionId, redirectOrigin: window.location.origin, provider } }));
      browser.go(link);
    } catch (error) {
      notifyError(error as Error);
      setStarting(null);
    }
  };

  const matches = institutions.data?.filter((institution) => institution.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Flex vertical gap={16}>
      <Muted>
        You'll be sent to your bank to approve read-only access through {BANK_PROVIDER_NAMES[provider]}. Banks usually allow 90 to 180 days
        of access before you need to approve again.
      </Muted>
      {providers.length > 1 && (
        <div>
          <Segmented
            aria-label="Provider"
            value={provider}
            onChange={(value) => onProviderChange(value as BankProviderId)}
            options={providers.map((value) => ({ value, label: BANK_PROVIDER_NAMES[value] }))}
          />
        </div>
      )}
      <Flex gap={12}>
        <SelectField
          label="Country"
          options={COUNTRIES}
          value={country}
          onChange={(value) => setCountry(value as string)}
          showSearch
          style={{ flex: 1 }}
        />
        <TextField label="Search banks" value={search} onChange={setSearch} style={{ flex: 1 }} />
      </Flex>
      {institutions.isPending && <Spin />}
      {institutions.error && <Alert type="error" title={institutions.error.message} />}
      {matches?.length === 0 && <Muted>No banks match.</Muted>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
        {matches?.map((institution) => (
          <Card key={institution.id} size="small" hoverable={starting === null} styles={{ body: { padding: 0 } }}>
            <button
              type="button"
              onClick={() => start(institution.id)}
              disabled={starting !== null}
              style={{
                all: 'unset',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: 12,
                width: '100%',
                boxSizing: 'border-box',
                cursor: 'pointer',
              }}
            >
              <Avatar src={institution.logo || undefined} alt="" shape="square" />
              <Typography.Text strong>{institution.name}</Typography.Text>
              {starting === institution.id && <Spin size="small" />}
            </button>
          </Card>
        ))}
      </div>
    </Flex>
  );
}
