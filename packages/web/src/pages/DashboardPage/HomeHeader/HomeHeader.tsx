import { PlusOutlined, SettingOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { useHomeHeader } from './useHomeHeader.ts';

interface HomeHeaderProperties {
  readonly onCustomise: () => void;
}

export function HomeHeader({ onCustomise }: HomeHeaderProperties) {
  const { isWide, canAdd, addTransaction } = useHomeHeader();
  return (
    <PageHeader
      title="Home"
      extra={
        <>
          <Button icon={<SettingOutlined aria-hidden />} onClick={onCustomise}>
            Customise
          </Button>
          {isWide && (
            <Button type="primary" icon={<PlusOutlined aria-hidden />} disabled={!canAdd} onClick={addTransaction}>
              Add transaction
            </Button>
          )}
        </>
      }
    />
  );
}
