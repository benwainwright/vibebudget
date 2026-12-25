import { Card, Flex, Typography, Button } from 'antd';
import { CardTitle } from '../../../components/CardTitle/CardTitle.tsx';
import { DownloadOutlined } from '@ant-design/icons';
import type { useDataPage } from '../useDataPage.ts';

type ExportCardProperties = Readonly<Pick<ReturnType<typeof useDataPage>, 'exportData'>>;

export function ExportCard({ exportData }: ExportCardProperties) {
  return (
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
  );
}
