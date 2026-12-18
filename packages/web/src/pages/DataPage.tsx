import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Modal, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { client, unwrap } from '../api.ts';
import { AccessTokens } from '../components/AccessTokens.tsx';
import { notifyError, notifySuccess } from '../notify.ts';
import { CardTitle, Field, Muted, PageHeader } from '../ui.tsx';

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
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Import and export" />
      <Muted>
        Move everything to another copy of this app, such as from your computer to the web: accounts, transactions with their notes and
        tags, categories, budgets, targets, rules and scheduled transactions.
      </Muted>

      <Card title={<CardTitle>1. Export from this copy</CardTitle>}>
        <Flex vertical gap={12} align="flex-start">
          <Typography.Text>
            Saves a file with everything in this copy. Bank links aren’t included: you link your banks again after importing.
          </Typography.Text>
          <Button type="primary" icon={<DownloadOutlined aria-hidden />} loading={exportData.isPending} onClick={() => exportData.mutate()}>
            Export everything
          </Button>
        </Flex>
      </Card>

      <Card title={<CardTitle>2. Import into the other copy</CardTitle>}>
        <Flex vertical gap={12} align="flex-start">
          <Alert
            type="warning"
            title="Importing replaces everything"
            description="Whatever is in this copy now, including its bank links, is replaced by what’s in the file."
          />
          <Field label="Export file" description="Choose a budget-….json file">
            {(id) => (
              <input
                id={id}
                type="file"
                accept="application/json,.json"
                onChange={(event) => setFile((event.currentTarget.files as FileList).item(0))}
              />
            )}
          </Field>
          <Button
            danger
            icon={<UploadOutlined aria-hidden />}
            disabled={file === null}
            loading={importData.isPending}
            onClick={() => setConfirming(true)}
          >
            Import
          </Button>
        </Flex>
      </Card>

      <Card title={<CardTitle>3. Link your banks again</CardTitle>}>
        <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <li>
            On <Link to="/accounts">Accounts</Link>, link each bank again. An account the bank recognises picks up where the export left
            off, so nothing comes in twice.
          </li>
          <li>
            If a bank shows up as a new account instead, choose <b>Combine with an older copy</b> from that account’s menu and pick the
            imported one.
          </li>
          <li>Moving money between Monzo pots is switched off by the import. Switch it back on in Categories when you’re ready.</li>
        </ul>
      </Card>

      <AccessTokens />

      <Modal
        open={confirming}
        onCancel={() => setConfirming(false)}
        title="Replace everything here?"
        destroyOnHidden
        footer={[
          <Button key="keep" onClick={() => setConfirming(false)}>
            Keep what’s here
          </Button>,
          <Button
            key="replace"
            type="primary"
            danger
            onClick={() => {
              setConfirming(false);
              importData.mutate(file as File);
            }}
          >
            Replace everything
          </Button>,
        ]}
      >
        <Typography.Text>
          Everything in this copy of the app is replaced by {file?.name}. This can’t be undone, so export this copy first if you might want
          it back.
        </Typography.Text>
      </Modal>
    </Flex>
  );
}
