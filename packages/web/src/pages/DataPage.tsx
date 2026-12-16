import { Alert, Button, Card, FileInput, Group, List, Modal, Stack, Text, Title } from '@mantine/core';
import { IconDownload, IconUpload } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { client, unwrap } from '../api.ts';
import { notifyError, notifySuccess } from '../notify.ts';

/** Saves `text` as a file in the browser's downloads. */
export const download = {
  save(text: string, filename: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  },
};

/** The file's text, gzipped where the browser can, which keeps big histories under upload limits. */
export async function packFile(file: Blob): Promise<{ body: Blob; type: string }> {
  if (typeof CompressionStream === 'undefined') return { body: file, type: 'application/json' };
  const stream = new Response(await file.arrayBuffer()).body as ReadableStream<Uint8Array>;
  const zipped = await new Response(
    stream.pipeThrough(new CompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>),
  ).blob();
  return { body: zipped, type: 'application/gzip' };
}

/** Moving everything to another copy of the app, such as from your computer to the web. */
export function DataPage() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [confirming, setConfirming] = useState(false);

  const exportData = useMutation({
    mutationFn: async () => {
      const data = await unwrap(client.export.$get());
      download.save(JSON.stringify(data), `budget-${data.exportedAt.slice(0, 10)}.json`);
      return data;
    },
    onSuccess: (data) => notifySuccess(`Exported ${data.tables.transactions.length} transactions`),
    onError: notifyError,
  });

  const importData = useMutation({
    mutationFn: async (chosen: File) => {
      const { body, type } = await packFile(chosen);
      return unwrap(client.import.$post(undefined, { init: { body, headers: { 'content-type': type } } }));
    },
    onSuccess: async (summary) => {
      setFile(null);
      notifySuccess(`Imported ${summary.transactions} transactions in ${summary.accounts} accounts`);
      await queryClient.invalidateQueries();
    },
    onError: notifyError,
  });

  return (
    <Stack maw={720}>
      <Title order={2}>Import and export</Title>
      <Text c="dimmed">
        Move everything to another copy of this app, such as from your computer to the web: accounts, transactions with their notes and
        tags, categories, budgets, targets, rules and scheduled transactions.
      </Text>

      <Card withBorder>
        <Stack gap="sm">
          <Title order={4}>1. Export from this copy</Title>
          <Text size="sm">
            Saves a file with everything in this copy. Bank links aren’t included: you link your banks again after importing.
          </Text>
          <Group>
            <Button leftSection={<IconDownload size={16} />} loading={exportData.isPending} onClick={() => exportData.mutate()}>
              Export everything
            </Button>
          </Group>
        </Stack>
      </Card>

      <Card withBorder>
        <Stack gap="sm">
          <Title order={4}>2. Import into the other copy</Title>
          <Alert color="orange" title="Importing replaces everything">
            Whatever is in this copy now, including its bank links, is replaced by what’s in the file.
          </Alert>
          <FileInput
            label="Export file"
            placeholder="Choose a budget-….json file"
            accept="application/json,.json"
            value={file}
            onChange={setFile}
            clearable
          />
          <Group>
            <Button
              color="orange"
              leftSection={<IconUpload size={16} />}
              disabled={file === null}
              loading={importData.isPending}
              onClick={() => setConfirming(true)}
            >
              Import
            </Button>
          </Group>
        </Stack>
      </Card>

      <Card withBorder>
        <Stack gap="sm">
          <Title order={4}>3. Link your banks again</Title>
          <List size="sm" spacing="xs">
            <List.Item>
              On <Link to="/accounts">Accounts</Link>, link each bank again. An account the bank recognises picks up where the export left
              off, so nothing comes in twice.
            </List.Item>
            <List.Item>
              If a bank shows up as a new account instead, choose <b>Combine with an older copy</b> from that account’s menu and pick the
              imported one.
            </List.Item>
            <List.Item>
              Moving money between Monzo pots is switched off by the import. Switch it back on in Categories when you’re ready.
            </List.Item>
          </List>
        </Stack>
      </Card>

      <Modal opened={confirming} onClose={() => setConfirming(false)} title="Replace everything here?">
        <Stack>
          <Text size="sm">
            Everything in this copy of the app is replaced by {file?.name}. This can’t be undone, so export this copy first if you might
            want it back.
          </Text>
          <Group justify="end">
            <Button variant="default" onClick={() => setConfirming(false)}>
              Keep what’s here
            </Button>
            <Button
              color="orange"
              onClick={() => {
                setConfirming(false);
                importData.mutate(file as File);
              }}
            >
              Replace everything
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
