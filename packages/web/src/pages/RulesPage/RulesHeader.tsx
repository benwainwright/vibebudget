import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { PlayCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import type { Rules } from './useRulesPage.ts';

const WHAT_APPLYING_DOES =
  'Renames payees, sets memos, and gives transactions the categories rules and scheduled payments say, apart from any you chose or typed yourself';

type RulesHeaderProperties = Readonly<Pick<Rules, 'apply' | 'setEditing'>>;

export function RulesHeader({ apply, setEditing }: RulesHeaderProperties) {
  return (
    <PageHeader
      title="Rules"
      extra={
        <>
          <ConnectedButton
            icon={<PlayCircleOutlined aria-hidden />}
            loading={apply.isPending}
            onClick={() => {
              apply.mutate();
            }}
            explains={WHAT_APPLYING_DOES}
          >
            Apply rules
          </ConnectedButton>
          <Button
            type="primary"
            icon={<PlusOutlined aria-hidden />}
            onClick={() => {
              setEditing('new');
            }}
          >
            Add rule
          </Button>
        </>
      }
    />
  );
}
