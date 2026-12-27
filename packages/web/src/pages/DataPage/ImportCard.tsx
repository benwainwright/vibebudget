import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { Card, Flex } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { ExportFile } from './ExportFile.tsx';
import { UploadOutlined } from '@ant-design/icons';
import type { useDataPage } from './useDataPage.ts';

type ImportCardProperties = Readonly<
  Pick<ReturnType<typeof useDataPage>, 'imports' | 'setFile' | 'file' | 'importData' | 'askToImport' | 'problem'>
>;

export function ImportCard({ imports, setFile, file, importData, askToImport, problem }: ImportCardProperties) {
  return (
    <Card title={<CardTitle>2. Import into the other copy</CardTitle>}>
      <Flex vertical gap={12} align="flex-start">
        <Notice
          type="warning"
          title="Importing replaces everything"
          description="Whatever is in this copy now, including its link to Monzo, is replaced by what’s in the file. Moving money between Monzo pots is switched off."
        />
        <ExportFile imports={imports} file={file} setFile={setFile} problem={problem} />
        <ConnectedButton danger icon={<UploadOutlined aria-hidden />} loading={importData.isPending} onClick={askToImport}>
          Import
        </ConnectedButton>
      </Flex>
    </Card>
  );
}
