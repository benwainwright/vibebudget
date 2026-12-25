import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { download, packFile } from './export-file.ts';
import { notifySuccess, notifyError } from '../../notify/notify.ts';
import { Flex, Card, Typography, Button, Alert } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { CardTitle } from '../../components/CardTitle/CardTitle.tsx';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { Field } from '../../components/Field/Field.tsx';
import { Link } from 'react-router';
import { ConfirmPanel } from '../../components/ConfirmPanel/ConfirmPanel.tsx';

export function DataPage() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [imports, setImports] = useState(0);

  const exportData = useMutation({
    mutationFn: async () => {
      const data = await unwrap(client.export.$get());
      download.save(JSON.stringify(data), `budget-${data.exportedAt.slice(0, 10)}.json`);
      return data;
    },
    onSuccess: (data) => {
      notifySuccess(`Exported ${String(data.tables.transactions.length)} transactions`);
    },
    onError: notifyError,
  });

  const importData = useMutation({
    mutationFn: async (chosen: File) => {
      const { body, type } = await packFile(chosen);
      return unwrap(client.import.$post(undefined, { init: { body, headers: { 'content-type': type } } }));
    },
    onSuccess: async (summary) => {
      setFile(null);
      setImports((count) => count + 1);
      notifySuccess(`Imported ${String(summary.transactions)} transactions in ${String(summary.accounts)} accounts`);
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
            Saves a file with everything in this copy. Links to Monzo aren’t included: you link it again after importing.
          </Typography.Text>
          <Button
            type="primary"
            icon={<DownloadOutlined aria-hidden />}
            loading={exportData.isPending}
            onClick={() => {
              exportData.mutate();
            }}
          >
            Export everything
          </Button>
        </Flex>
      </Card>

      <Card title={<CardTitle>2. Import into the other copy</CardTitle>}>
        <Flex vertical gap={12} align="flex-start">
          <Alert
            type="warning"
            title="Importing replaces everything"
            description="Whatever is in this copy now, including its link to Monzo, is replaced by what’s in the file."
          />
          <Field label="Export file" description="Choose a budget-….json file">
            {(id) => (
              <input
                key={imports}
                id={id}
                type="file"
                accept="application/json,.json"
                onChange={(event) => {
                  setFile((event.currentTarget.files as FileList).item(0));
                }}
              />
            )}
          </Field>
          <Button
            danger
            icon={<UploadOutlined aria-hidden />}
            disabled={file === null}
            loading={importData.isPending}
            onClick={() => {
              setConfirming(true);
            }}
          >
            Import
          </Button>
        </Flex>
      </Card>

      <Card title={<CardTitle>3. Link Monzo again</CardTitle>}>
        <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <li>
            On <Link to="/accounts">Accounts</Link>, link Monzo again. An account it recognises picks up where the export left off, so
            nothing comes in twice.
          </li>
          <li>
            Moving money between Monzo pots is switched off by the import. Switch it back on in <Link to="/settings/pots">Monzo pots</Link>{' '}
            when you’re ready.
          </li>
        </ul>
      </Card>

      <ConfirmPanel
        open={confirming}
        title="Replace everything here?"
        confirmText="Replace everything"
        cancelText="Keep what’s here"
        danger
        onConfirm={() => {
          importData.mutate(file as File);
        }}
        onClose={() => {
          setConfirming(false);
        }}
      >
        Everything in this copy of the app is replaced by {file?.name}. This can’t be undone, so export this copy first if you might want it
        back.
      </ConfirmPanel>
    </Flex>
  );
}
