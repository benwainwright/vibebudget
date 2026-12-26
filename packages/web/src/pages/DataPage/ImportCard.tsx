import { Card, Flex, Alert, Button } from 'antd';
import { CardTitle } from '#src/components/CardTitle.tsx';
import { ExportFile } from './ExportFile.tsx';
import { UploadOutlined } from '@ant-design/icons';
import type { useDataPage } from './useDataPage.ts';

type ImportCardProperties = Readonly<Pick<ReturnType<typeof useDataPage>, 'imports' | 'setFile' | 'file' | 'importData' | 'setConfirming'>>;

export function ImportCard({ imports, setFile, file, importData, setConfirming }: ImportCardProperties) {
  return (
    <Card title={<CardTitle>2. Import into the other copy</CardTitle>}>
      <Flex vertical gap={12} align="flex-start">
        <Alert
          type="warning"
          title="Importing replaces everything"
          description="Whatever is in this copy now, including its link to Monzo, is replaced by what’s in the file. Moving money between Monzo pots is switched off."
        />
        <ExportFile imports={imports} file={file} setFile={setFile} />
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
  );
}
