import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { Flex, Typography } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { parseQuery } from '@budget/core';
import type { useMatchPreview } from './useMatchPreview.ts';
import type { MatchPreviewProperties } from './MatchPreview.tsx';

type PreviewButtonProperties = Readonly<
  Pick<ReturnType<typeof useMatchPreview>, 'preview' | 'result'> & Pick<MatchPreviewProperties, 'query'>
>;

export function PreviewButton({ preview, result, query }: PreviewButtonProperties) {
  return (
    <Flex gap={12} align="center" wrap>
      <ConnectedButton
        size="small"
        icon={<SearchOutlined aria-hidden />}
        loading={preview.isPending}
        disabled={query.trim() === '' || !parseQuery(query).ok}
        onClick={() => {
          preview.mutate(query);
        }}
      >
        Preview matches
      </ConnectedButton>
      {result && (
        <Typography.Text role="status" data-testid="match-count">
          Matches {result.count} saved transaction{result.count === 1 ? '' : 's'}
          {result.count > result.examples.length ? `, latest ${String(result.examples.length)} shown` : ''}
        </Typography.Text>
      )}
      {preview.error && (
        <Typography.Text type="danger" role="alert">
          {preview.error.message}
        </Typography.Text>
      )}
    </Flex>
  );
}
