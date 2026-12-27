import { PlayCircleOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';

interface SaveButtonsProperties {
  readonly save: string;
  readonly onCancel: () => void;
}

export function SaveButtons({ save, onCancel }: SaveButtonsProperties) {
  return (
    <FormButtons
      save={save}
      onCancel={onCancel}
      extra={
        <Button htmlType="submit" value="apply" icon={<PlayCircleOutlined aria-hidden />}>
          {save} and apply
        </Button>
      }
    />
  );
}
