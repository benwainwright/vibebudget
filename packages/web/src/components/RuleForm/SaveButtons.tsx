import { PlayCircleOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';

interface SaveButtonsProperties {
  readonly onCancel: () => void;
}

export function SaveButtons({ onCancel }: SaveButtonsProperties) {
  return (
    <FormButtons
      save="Save rule"
      onCancel={onCancel}
      extra={
        <Button htmlType="submit" value="apply" icon={<PlayCircleOutlined aria-hidden />}>
          Save and apply
        </Button>
      }
    />
  );
}
